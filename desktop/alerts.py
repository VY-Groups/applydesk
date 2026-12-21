"""Parse locally supplied LinkedIn job alerts. Never follow a link or load a remote image."""
from __future__ import annotations

from email import policy
from email.parser import BytesParser
from email.utils import parseaddr
from html.parser import HTMLParser
import re
from urllib.parse import urlsplit, parse_qs


def compact(value, size=140):
    return " ".join(value.split())[:size]


def job_number(href):
    try:
        url = urlsplit(href)
        host = (url.hostname or "").lower()
        if url.scheme != "https" or not (host == "linkedin.com" or host.endswith(".linkedin.com")):
            return None
        if url.username or url.password:
            return None
        match = re.fullmatch(r"/(?:comm/)?jobs/view/(?:[^/]*-)?(\d{4,16})/?", url.path)
        if match:
            return match.group(1)
        if url.path.startswith("/jobs/"):
            num = parse_qs(url.query).get("currentJobId", [""])[0]
            return num if re.fullmatch("[0-9]{4,16}", num) else None
    except ValueError:
        return None


class AlertHTML(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.pending = None
        self.anchor = None
        self.rows = {}
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "head"):
            self.skip += 1
        if self.skip:
            return
        if tag == "a":
            num = job_number(dict(attrs).get("href") or "")
            self.anchor = num
            if num:
                self.pending = num
                self.rows.setdefault(num, [[], []])

    def handle_endtag(self, tag):
        if tag in ("script", "style", "head"):
            self.skip = max(0, self.skip - 1)
        if tag == "a":
            self.anchor = None

    def handle_data(self, data):
        val = compact(data)
        if self.skip or not self.pending or not val:
            return
        if re.match(r"^(view (?:all|job)|easy apply|apply now|actively|promoted|see all|unsubscribe|meet the|connections?|[0-9]+ (?:min|hour|day))", val, re.I):
            return
        linked, rest = self.rows[self.pending]
        if self.anchor:
            if val not in linked and len(linked) < 4:
                linked.append(val)
        elif len(rest) < 6:
            rest.append(val)


def row(number, title, extras):
    parts = [e for e in extras if e != title and not e.startswith("http")]
    pieces = re.split(r"\s+[·•|]\s+", parts[0]) if parts else []
    company = pieces[0] if pieces else ""
    location = pieces[1] if len(pieces) > 1 else parts[1] if len(parts) > 1 else ""
    return dict(key="linkedin:" + number, title=compact(title), company=compact(company),
                location=compact(location), description="", email="", source="Gmail alert",
                url="https://www.linkedin.com/jobs/view/" + number + "/")


def text_rows(text):
    previous = []
    for line in text.splitlines():
        link = re.search(r"https://[^\s<>]+", line)
        if link:
            number = job_number(link.group().rstrip(".,)"))
            if number and previous:
                block = previous[-3:]
                if len(block) > 1 and re.search(r"\s+[·•|]\s+", block[-1]):
                    block = block[-2:]
                yield row(number, block[0], block[1:])
            previous.clear()
        elif line.strip() and not re.match(r"^(?:view job|easy apply|apply now|your job alert|view all|actively recruiting)", line.strip(), re.I):
            previous.append(compact(line))


def parse_message(raw):
    if len(raw) > 4_000_000:
        raise ValueError("Alert exceeds 4 MB")
    message = BytesParser(policy=policy.default).parsebytes(raw)
    sender = parseaddr(str(message.get("From", "")))[1].lower()
    if sender not in {"jobalerts-noreply@linkedin.com", "jobs-noreply@linkedin.com",
                      "jobs-listings@linkedin.com", "jobs@linkedin.com"}:
        return []
    found = {}
    for part in message.walk():
        if part.get_content_type() not in {"text/html", "text/plain"} or part.get_filename():
            continue
        body = part.get_content()
        if part.get_content_type() == "text/html":
            html = AlertHTML()
            html.feed(body)
            for number, (linked, rest) in html.rows.items():
                if linked:
                    found[number] = row(number, linked[0], linked[1:] + rest)
        else:
            for j in text_rows(body):
                found.setdefault(j["key"].split(":")[-1], j)
    return list(found.values())[:100]

