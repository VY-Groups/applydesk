import base64
from email.message import EmailMessage
from email.policy import SMTP
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
from uuid import uuid4

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from desktop.alerts import job_number, parse_message
from desktop.bridge import Desktop, UserError, validate_draft

def mail(sender="jobalerts-noreply@linkedin.com", html=True):
    m=EmailMessage()
    m["From"]=sender
    m["To"]="test@sample.org"
    m["Subject"]="Job alert"
    m.set_content("Cloud Engineer\nMeridian\nNoida\nhttps://www.linkedin.com/comm/jobs/view/123456789?utm_campaign=mail")
    if html:
        m.add_alternative("""<a href="https://www.linkedin.com/comm/jobs/view/123456789?utm_medium=mail"><b>Cloud Engineer</b></a>
            <p>Meridian · Noida</p><a href="https://www.linkedin.com/jobs/view/123456789/">View job</a>
            <a href="https://www.linkedin.com/jobs/view/234567-1234987">Linux Engineer</a>
            <div>Orbit · Delhi</div><a href="https://test.invalid/">Other</a>""", subtype="html")
    return m.as_bytes()

def outgoing():
    m=EmailMessage(policy=SMTP)
    m["To"]="jobs@acme.co.in"
    m["From"]="test@sample.org"
    m["Subject"]="Application"
    m.set_content("Hello")
    m.add_attachment(b"%PDF-1.4\nTest PDF",maintype="application",subtype="pdf",filename="test.pdf")
    return m

class Alerts(TestCase):
    def test_only_job_urls(self):
        self.assertIsNone(job_number("https://linkedin.com.test.invalid/jobs/view/12345"))
        self.assertIsNone(job_number("https://linkedin.com@else.in/jobs/view/12345"))
        self.assertIsNone(job_number("https://www.linkedin.com/feed/update/123456/"))
        self.assertEqual(job_number("https://www.linkedin.com/jobs/view/new-devops-44444"),"44444")

    def test_no_recruiter_guesses(self):
        found=parse_message(mail())
        self.assertEqual(len(found),2)
        self.assertEqual(found[0]["email"],"")
        self.assertEqual(found[0]["location"],"Noida")
        self.assertEqual(found[1]["company"],"Orbit")
        self.assertNotIn("utm",found[0]["url"])

    def test_text_and_sender(self):
        self.assertEqual(parse_message(mail(html=False))[0]["title"],"Cloud Engineer")
        self.assertEqual(parse_message(mail("unauthorized@unknown.org")),[])

    def test_attachment_and_sender(self):
        m=outgoing()
        self.assertTrue(validate_draft(m.as_string(),"test@sample.org"))
        with self.assertRaises(UserError):
            validate_draft(m.as_string(),"other@sample.org")
        m["Bcc"]="person@other.org"
        with self.assertRaises(UserError):
            validate_draft(m.as_string(),"test@sample.org")

class DesktopTests(TestCase):
    def setUp(self):
        folder=TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.app=Desktop(folder.name)
        self.app.session=object()
        self.app.email="test@sample.org"

    def test_repeat_alerts(self):
        data={"raw":base64.urlsafe_b64encode(mail()).decode()}
        with patch.object(self.app,"gmail",side_effect=[{"messages":[{"id":"abc123"}]},data,{"messages":[{"id":"abc123"}]}]) as call:
            self.assertEqual(len(self.app.sync()["jobs"]),2)
            self.assertEqual(len(self.app.sync()["jobs"]),2)
            self.assertEqual(call.call_count,3)

    def test_queue_is_specific_to_account(self):
        self.test_repeat_alerts()
        self.app.email="other@sample.org"
        self.assertFalse(self.app.queue()["jobs"])

    def test_draft_once(self):
        obj=dict(id=str(uuid4()),raw=outgoing().as_string())
        with patch.object(self.app,"gmail",return_value={"id":"draft-a"}) as gmail:
            self.assertEqual(self.app.draft(obj)["id"],"draft-a")
            with self.assertRaises(UserError):self.app.draft(obj)
            self.assertEqual(gmail.call_count,1)
            self.assertEqual(gmail.call_args.args,("drafts",))

    def test_uncertain_draft_never_replays(self):
        obj=dict(id=str(uuid4()),raw=outgoing().as_string())
        with patch.object(self.app,"gmail",side_effect=TimeoutError) as g:
            with self.assertRaises(UserError): self.app.draft(obj)
            with self.assertRaises(UserError): self.app.draft(obj)
            self.assertEqual(g.call_count,1)

    def test_schedules_and_model(self):
        self.assertEqual(self.app.settings({"minutes":30})["minutes"],30)
        with self.assertRaises(UserError):self.app.settings({"minutes":1})
        with self.assertRaises(UserError):self.app.settings({"model":"remote:cloud"})
        self.assertEqual(self.app.settings({"model":"llama3.2:3b"})["model"],"llama3.2:3b")

    def test_rewrite_stub(self):
        self.app.settings({"model":"sample:latest"})
        from io import BytesIO
        responses=[BytesIO(json.dumps(x).encode()) for x in [{"models":[{"name":"sample:latest"}]},
                                                              {"message":{"content":"Updated application"}}]]
        with patch("desktop.bridge.urllib.request.build_opener") as op:
            op.return_value.open.side_effect=responses
            result=self.app.rewrite({"body":"Example application"})
            self.assertEqual(result["text"],"Updated application")
            self.assertEqual(op.return_value.open.call_args.args[0].full_url,"http://127.0.0.1:11434/api/chat")


class DesktopRoutes(TestCase):
    """Exercise the actual request handler without opening network ports or Gmail."""
    def request(self, method, route, origin="http://127.0.0.1:8765", payload=b"{}"):
        from io import BytesIO
        from types import SimpleNamespace
        from start import AppHandler
        wire = (f"{method} {route} HTTP/1.0\r\nHost: 127.0.0.1:8765\r\nOrigin: {origin}\r\n"
                f"X-Applydesk: desktop-v1\r\nContent-Type: application/json\r\nContent-Length: {len(payload)}\r\n\r\n")
        out=BytesIO()
        conn=SimpleNamespace(makefile=lambda *a:BytesIO(wire.encode()+payload),sendall=out.write)
        with TemporaryDirectory() as folder:
            AppHandler(conn,("127.0.0.1",12998),SimpleNamespace(desktop=Desktop(folder)))
        return out.getvalue()

    def test_static_and_desktop_status(self):
        self.assertIn(b"<title>Applydesk",self.request("GET","/"))
        self.assertIn(b"text/javascript",self.request("GET","/app.mjs"))
        self.assertIn(b"application/wasm",self.request("GET","/vendor/tesseract-core-lstm.wasm"))
        self.assertIn(b'"connected": false',self.request("POST","/api/status"))
        self.assertIn(b"400 Bad Request",self.request("POST","/api/connect"))

    def test_origin_and_routes(self):
        self.assertIn(b"403 Forbidden",self.request("POST","/api/status","https://unknown.invalid"))
        self.assertIn(b"404 Not Found",self.request("GET","/../start.py"))
        self.assertIn(b"404 Not Found",self.request("POST","/api/send"))
        self.assertIn(b"400 Bad Request",self.request("POST","/api/settings",payload=b"invalid"))

