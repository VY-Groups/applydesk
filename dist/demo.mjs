import {defaults} from './engine.mjs';
export const sampleProfile={...defaults,name:'Alex Rao',email:'alex@example.com',skills:'AWS, Docker, Kubernetes, Linux, Jenkins, GitHub Actions, Git, Ansible, Terraform, Python, Bash, CI/CD, EKS, PostgreSQL, Grafana, Zabbix, Monitoring, Automation, Prometheus, EC2, IAM, VPC, Azure, GitLab CI, SQL',evidence:'In my current role, I maintain Jenkins pipelines and automate Linux deployments with Ansible.'};
const data=[
 ['DevOps Engineer','OrbitStack','Noida, UP','Hybrid','New',1,'Build and maintain CI/CD pipelines with Jenkins and GitHub Actions. Help developers deploy containerized services to AWS using Docker and Kubernetes. The team uses Linux, Terraform and ArgoCD to keep deployments consistent.','2–4 years','₹9–14 LPA'],
 ['Cloud Platform Engineer','Meridian Labs','Gurugram, HR','On-site','Saved',4,'Run AWS infrastructure and EKS clusters with Terraform, Helm, Python, Linux and Prometheus. Improve monitoring and work with product engineers on reliable releases.','3+ years','₹12–18 LPA'],
 ['Site Reliability Engineer','Northloop','Remote, India','Remote','New',6,'Keep Kubernetes workloads healthy using Linux, Grafana, Prometheus and Datadog. Troubleshoot service incidents, tune PostgreSQL and Redis, and automate routine checks with Python.','3–5 years',''],
 ['AWS Cloud Engineer','Layerbird','New Delhi, IN','Hybrid','New',10,'Support AWS, EC2 and VPC networking. Manage secure IAM configurations and CloudFormation templates. Maintain CloudWatch dashboards and help maintain Linux servers.','2–4 years','₹8–12 LPA'],
 ['DevOps Specialist','PrismForge','Bengaluru, KA','On-site','New',15,'Build CI/CD tooling with Azure DevOps, Linux, Git, Jenkins, Docker and Terraform. Work with Azure, PowerShell, Helm and Kubernetes in a production environment.','4+ years',''],
 ['Linux Administrator','Corefield','Noida, UP','On-site','Saved',26,'Handle Linux, PostgreSQL, Nginx and Zabbix operations. Automate patch rollouts in Ansible and Bash. Investigate DNS and networking incidents.','2+ years','₹7–10 LPA'],
 ['Cloud Operations Engineer','Fieldnote','Pune, MH','Hybrid','New',28,'Help maintain GCP, Kubernetes, Terraform, Vault, monitoring and networking. Deploy Python services and configure CloudWatch for cross-cloud operations.','4+ years',''],
 ['Platform Engineer','Trellis Cloud','Remote, India','Remote','Draft',42,'Maintain Linux services, Kubernetes, infrastructure as code and Jenkins pipelines using Terraform and Bash.','2+ years',''],
 ['DevOps Engineer','Cobalt Works','Gurugram, HR','Hybrid','Applied',60,'Maintain AWS and CI/CD workflows with Docker and Jenkins.','2 years',''],
 ['Infrastructure Engineer','Everplane','New Delhi, IN','On-site','Interview',120,'Maintain Linux and Windows Server systems. Work on monitoring and SSL automation.','3 years','']
];
export function samples(){
 return data.map(([title,company,location,mode,stage,hours,text,years,salary],i)=>({
 id:'sample'+i,title,company,location,mode,stage,created:Date.now()-hours*3600000,updated:Date.now()-hours*3600000,
 description:text+'\n\nExperience required: '+years+'.',years,salary,source:'Sample alert',email:'',url:'',demo:true,
 history:[{at:Date.now()-hours*3600000,stage}],due:'',notes:''
 }))
}
