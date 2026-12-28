// Skill taxonomy. Format per entry: "Canonical|alias|alias".
// A leading "=" on any form makes it case-sensitive (for ambiguous words: Go, R, Excel...).
// Aliases count as a SYNONYM match; the exact JD wording counts as an EXACT match.

const RAW = {
  'Programming Languages': [
    'Python', 'Java', 'JavaScript|=JS|ECMAScript', 'TypeScript', 'C++|CPP', 'C#|C Sharp', '=C', '=Go|Golang',
    'Rust', 'Ruby', 'PHP', 'Swift', 'Kotlin', 'Objective-C', 'Scala', 'Perl', 'MATLAB', '=R|R programming|RStudio',
    'SAS', 'Dart', 'Bash|Shell Scripting|Shell Script', 'PowerShell', 'SQL', 'VBA', 'Solidity', 'Haskell', 'Elixir',
    'Lua', 'Julia', 'Assembly',
  ],
  'Frontend': [
    'React|React.js|ReactJS', 'Next.js|NextJS', 'Vue.js|Vue|VueJS', 'Nuxt|Nuxt.js', 'Angular|AngularJS', 'Svelte|SvelteKit',
    'Redux', 'jQuery', 'HTML|HTML5', 'CSS|CSS3', 'Tailwind CSS|Tailwind|TailwindCSS', 'Sass|SCSS', 'Bootstrap',
    'Material UI|MUI', 'Webpack', 'Vite', 'Responsive Design', 'Web Accessibility|WCAG|=a11y', 'React Native',
    'Flutter', 'Three.js', 'D3.js|=D3',
  ],
  'Backend & APIs': [
    'Node.js|NodeJS|=Node', 'Express.js|ExpressJS|=Express', 'NestJS', 'Django', 'Flask', 'FastAPI', 'Spring Boot|Spring',
    '.NET|dotnet|.NET Core', 'ASP.NET', 'Ruby on Rails|=Rails', 'Laravel', 'REST APIs|REST API|RESTful|RESTful APIs|=REST',
    'GraphQL', 'gRPC', 'Microservices|Microservice Architecture', 'WebSockets|WebSocket', 'Server-Sent Events|=SSE',
    'JWT|JSON Web Tokens', 'OAuth|OAuth2|OAuth 2.0', 'Prisma', 'Hibernate', 'Celery', 'RabbitMQ', 'Kafka|Apache Kafka',
    'System Design', 'Distributed Systems', 'Serverless', 'API Design', 'Object-Oriented Programming|=OOP',
    'Data Structures', 'Algorithms', 'Design Patterns',
  ],
  'Databases & Data': [
    'PostgreSQL|Postgres', 'MySQL', 'SQL Server|MSSQL|T-SQL', 'SQLite', 'Oracle Database|=Oracle', 'MongoDB|=Mongo',
    'Redis', 'Elasticsearch', 'DynamoDB', 'Cassandra', 'Firebase', 'Supabase', 'NoSQL', 'Snowflake', 'BigQuery',
    'Redshift', 'Databricks', 'Apache Spark|=Spark|PySpark', 'Hadoop', 'Apache Airflow|Airflow', '=dbt', 'ETL|ELT',
    'Data Modeling', 'Data Warehousing|Data Warehouse', 'Data Pipelines|Data Pipeline', 'Data Engineering|Data Engineer',
    'Big Data', 'Data Governance', 'Data Quality',
  ],
  'Data Science & AI': [
    'Machine Learning|=ML', 'Deep Learning', 'Natural Language Processing|=NLP', 'Computer Vision',
    'Large Language Models|=LLM|=LLMs', 'Generative AI|GenAI|Gen AI', 'Prompt Engineering', 'Retrieval-Augmented Generation|=RAG',
    'AI Agents|Agentic AI|Multi-Agent Systems', 'LangChain', 'LangGraph|LangGraph.js', 'Hugging Face|HuggingFace',
    'OpenAI API', 'RLHF', 'Fine-Tuning|Fine Tuning', 'MLOps', 'Pandas', 'NumPy', 'scikit-learn|sklearn',
    'TensorFlow', 'PyTorch', 'Keras', 'OpenCV', 'Feature Engineering', 'Predictive Modeling', 'Time Series',
    'Statistics|Statistical Analysis|Statistical Modeling', 'A/B Testing|AB Testing|Split Testing|Experimentation',
    'Data Analysis|Data Analytics', 'Data Visualization', 'Data Annotation|Data Labeling', 'Jupyter',
    'Tableau', 'Power BI|PowerBI', 'Looker', 'Looker Studio|Data Studio', 'Qlik|Qlik Sense|QlikView', 'Alteryx',
    'SPSS', 'Stata', '=Excel|=Microsoft Excel|=MS Excel|=MS-Excel', 'Google Sheets', 'VLOOKUP|XLOOKUP', 'Pivot Tables|PivotTables',
  ],
  'Cloud & DevOps': [
    'AWS|Amazon Web Services', 'Microsoft Azure|=Azure', 'Google Cloud|GCP|Google Cloud Platform', 'Oracle Cloud|OCI',
    'Docker', 'Kubernetes|=K8s', 'Terraform', 'Ansible', 'CloudFormation', 'Jenkins', 'GitHub Actions', 'GitLab CI|GitLab',
    'CI/CD|Continuous Integration|Continuous Delivery|Continuous Deployment', 'Linux|Unix', 'Git', 'GitHub', 'Bitbucket',
    'AWS Lambda|=Lambda', '=EC2', '=S3', 'Vercel', 'Netlify', 'Heroku', 'Nginx', 'Prometheus', 'Grafana', 'Datadog',
    'Infrastructure as Code|=IaC', 'Site Reliability Engineering|=SRE', 'DevOps', 'Monitoring|Observability',
  ],
  'Testing & QA': [
    'Unit Testing|Unit Tests', 'Test Automation|Automated Testing|Automated Tests', 'Integration Testing',
    'Quality Assurance|=QA', 'Manual Testing', 'Selenium', 'Cypress', 'Playwright', 'Jest', 'Vitest', 'PyTest',
    'JUnit', 'Postman', 'Test-Driven Development|=TDD', 'Performance Testing|Load Testing',
  ],
  'Security': [
    'Cybersecurity|Cyber Security|Information Security|InfoSec', 'Network Security', 'Application Security|AppSec',
    'Penetration Testing|Pen Testing|Pentesting', 'Vulnerability Assessment|Vulnerability Management',
    'Threat Analysis|Threat Intelligence|Threat Modeling', 'Incident Response', 'Security Operations|=SOC',
    'Risk Assessment|Risk Analysis', '=SIEM', 'Splunk', 'Burp Suite', 'Nmap', 'Wireshark', 'Metasploit', 'OWASP',
    'Firewalls|Firewall', 'TCP/IP', 'Networking|Computer Networking', 'Encryption|Cryptography',
    'Identity and Access Management|=IAM', 'Active Directory', 'SOC 2|SOC2', 'ISO 27001', 'NIST', 'GDPR', 'HIPAA',
    'PCI DSS|PCI-DSS', 'OSINT',
  ],
  'Mobile & Games': ['iOS', 'Android', 'SwiftUI', 'Jetpack Compose', 'Unity', 'Unreal Engine'],
  'Design & Creative': [
    'Figma', '=Sketch', 'Adobe XD', 'Adobe Photoshop|Photoshop', 'Adobe Illustrator|Illustrator', 'InDesign',
    'Adobe Premiere Pro|Premiere Pro', 'After Effects', 'Final Cut Pro', 'Canva', 'Video Editing', 'Graphic Design',
    'UI Design|User Interface Design', 'UX Design|User Experience Design', 'UX Research|User Research',
    'Wireframing|Wireframes', 'Prototyping', 'Usability Testing', 'Design Systems|Design System', 'Interaction Design',
    'Typography', 'Branding', 'AutoCAD|=CAD', 'SolidWorks', 'Revit', 'Blender',
  ],
  'Marketing & Sales': [
    'Search Engine Optimization|=SEO', 'Search Engine Marketing|=SEM', 'Google Analytics|GA4', 'Google Ads|AdWords',
    'Meta Ads|Facebook Ads', 'HubSpot', 'Salesforce|=SFDC', '=CRM|Customer Relationship Management', 'Marketo', 'Mailchimp',
    'Content Marketing', 'Email Marketing', 'Social Media Marketing|Social Media Management', 'Copywriting',
    'Content Strategy', 'Marketing Automation', 'Digital Marketing', 'Performance Marketing', 'Brand Strategy',
    'Market Research', 'Competitive Analysis', 'Go-to-Market|=GTM', 'Lead Generation', 'Business Development',
    'Account Management', 'Cold Calling', 'Pipeline Management', 'Sales Forecasting', '=B2B', '=B2C', '=SaaS',
    'Customer Success', 'Customer Service|Customer Support', 'Conversion Rate Optimization|=CRO',
  ],
  'Product & Project': [
    'Product Management', 'Product Roadmap|Roadmapping|Product Roadmaps', 'User Stories', 'Product Strategy',
    'Project Management', 'Program Management', 'Agile|Agile Methodologies', 'Scrum', 'Kanban', 'Waterfall',
    '=PMP', 'Jira', 'Confluence', 'Asana', 'Trello', 'Notion', 'Stakeholder Management', 'Requirements Gathering',
    'Risk Management', 'Change Management', 'Vendor Management', '=KPIs|=KPI', '=OKRs|=OKR', 'Process Improvement',
    'Six Sigma|Lean Six Sigma', 'Business Analysis', 'Workflow Automation|Process Automation', 'Technical Writing',
    'Documentation',
  ],
  'Finance & Operations': [
    'Financial Modeling|Financial Models', 'Financial Analysis', 'Financial Reporting', 'Budgeting|Budget Management',
    'Forecasting', 'Valuation', 'Discounted Cash Flow|=DCF', 'Mergers and Acquisitions|=M&A', 'Due Diligence',
    '=GAAP', '=IFRS', 'QuickBooks', '=SAP', 'NetSuite', '=ERP', 'Accounts Payable', 'Accounts Receivable',
    'Reconciliation|Account Reconciliation', 'Auditing|Audit', 'Tax Preparation', 'Bloomberg Terminal',
    '=CPA', '=CFA', 'Underwriting', 'Compliance', 'Anti-Money Laundering|=AML', '=KYC', 'Supply Chain Management|Supply Chain',
    'Logistics', 'Inventory Management', 'Procurement', 'Operations Management', 'Microsoft PowerPoint|PowerPoint',
    '=Microsoft Word|=MS Word', 'Microsoft Office|MS Office|Office 365|Microsoft 365',
  ],
  'Licences & Certificates': [
    'Registered Nurse|=RN', '=ACLS|Advanced Cardiac Life Support|Advanced Cardiovascular Life Support', '=PALS|Pediatric Advanced Life Support',
    '=CNA|Certified Nursing Assistant', '=LPN|Licensed Practical Nurse', '=CISSP', '=CISA', '=CISM', '=CCNA', 'CompTIA Security+|Security+', 'CompTIA A+',
    "=CDL|Commercial Driver's License", '=OSHA', 'ServSafe|Food Handler', '=SHRM|SHRM-CP|SHRM-SCP',
    "Teaching Licence|Teaching License|Teaching Certificate|Teaching Credential", 'Certified Scrum Master|=CSM|Certified ScrumMaster',
  ],
  'Healthcare': [
    'Triage', 'Intensive Care|=ICU|Critical Care', 'IV Therapy', 'Wound Care', 'Vital Signs', 'Infection Control', 'Care Planning|Care Plan',
    'Patient Education', 'Patient Safety', 'Medical Terminology', 'Medical Billing', 'Medical Coding|=ICD-10', 'Case Management', 'Crisis Intervention',
  ],
  'Accounting': [
    'General Ledger', 'Month-End Close|Month End Closing', 'Financial Statements|Financial Statement', 'Journal Entries|Journal Entry', 'Internal Controls',
    'Variance Analysis', 'Cost Accounting', 'Bookkeeping',
  ],
  'Trades, Retail & Office': [
    'Preventive Maintenance|Preventative Maintenance', '=HVAC', 'Forklift', 'Blueprint Reading|Blueprints', 'CNC Machining|=CNC', 'Welding', 'Quality Control',
    'Lean Manufacturing', 'Food Safety', 'Point of Sale|=POS', 'Cash Handling', 'Merchandising', 'Warehouse Management|=WMS', 'Calendar Management',
    'Data Entry', 'Event Planning|Event Management', 'Travel Coordination|Travel Arrangements', 'Grant Writing', 'Fundraising', 'Special Education', 'Student Assessment',
    'Contract Negotiation',
  ],
  'People, Health & Other': [
    'Recruiting|Recruitment|Talent Acquisition', 'Onboarding', '=HRIS', 'Workday', 'Payroll', 'Employee Relations',
    'Compensation and Benefits', 'Patient Care', 'Electronic Health Records|=EHR|=EMR|Electronic Medical Records',
    '=Epic', '=CPR', '=BLS|Basic Life Support', 'Phlebotomy', 'Medication Administration', 'Clinical Research', 'Legal Research',
    'Contract Management', 'Litigation', 'Curriculum Development', 'Lesson Planning', 'Classroom Management',
    'Embedded Systems', '=FPGA', 'Verilog', '=VHDL', '=PLC', 'Simulink',
  ],
};

// Families: a resume skill in the same family is a RELATED (partial) match.
const FAMILIES = [
  ['PostgreSQL', 'MySQL', 'SQL Server', 'SQLite', 'Oracle Database', 'SQL'],
  ['MongoDB', 'DynamoDB', 'Cassandra', 'Redis', 'Firebase', 'NoSQL', 'Supabase'],
  ['AWS', 'Microsoft Azure', 'Google Cloud', 'Oracle Cloud'],
  ['React', 'Vue.js', 'Angular', 'Svelte', 'Next.js', 'Nuxt'],
  ['Django', 'Flask', 'FastAPI'],
  ['Node.js', 'Express.js', 'NestJS'],
  ['JavaScript', 'TypeScript'],
  ['Java', 'Kotlin', 'Scala'],
  ['C++', 'C', 'Rust'],
  ['Tableau', 'Power BI', 'Looker', 'Qlik', 'Looker Studio'],
  ['TensorFlow', 'PyTorch', 'Keras', 'scikit-learn'],
  ['Machine Learning', 'Deep Learning', 'Natural Language Processing', 'Computer Vision'],
  ['Large Language Models', 'Generative AI', 'Prompt Engineering', 'Retrieval-Augmented Generation', 'AI Agents', 'LangChain', 'LangGraph', 'OpenAI API', 'Fine-Tuning'],
  ['Jenkins', 'GitHub Actions', 'GitLab CI', 'CI/CD'],
  ['Docker', 'Kubernetes'],
  ['Terraform', 'CloudFormation', 'Ansible', 'Infrastructure as Code'],
  ['Jira', 'Asana', 'Trello', 'Confluence'],
  ['Salesforce', 'HubSpot', 'CRM'],
  ['Figma', 'Sketch', 'Adobe XD'],
  ['iOS', 'Swift', 'SwiftUI'],
  ['Android', 'Kotlin', 'Jetpack Compose'],
  ['React Native', 'Flutter'],
  ['Jest', 'Vitest', 'Cypress', 'Selenium', 'Playwright', 'PyTest', 'JUnit', 'Unit Testing', 'Test Automation'],
  ['Registered Nurse', 'LPN'],
  ['General Ledger', 'Bookkeeping', 'Journal Entries', 'Month-End Close'],
  ['QuickBooks', 'NetSuite', 'SAP', 'ERP'],
  ['Agile', 'Scrum', 'Kanban'],
  ['Snowflake', 'BigQuery', 'Redshift', 'Databricks', 'Data Warehousing'],
  ['SAS', 'SPSS', 'Stata', 'R'],
  ['Apache Spark', 'Hadoop', 'Kafka', 'Big Data'],
  ['Prometheus', 'Grafana', 'Datadog', 'Splunk', 'Monitoring'],
  ['Penetration Testing', 'Vulnerability Assessment', 'Burp Suite', 'Metasploit', 'Nmap', 'OWASP', 'Application Security'],
  ['Cybersecurity', 'Network Security', 'Security Operations', 'SIEM', 'Incident Response', 'Threat Analysis'],
  ['Excel', 'Google Sheets'],
  ['Search Engine Optimization', 'Search Engine Marketing', 'Content Marketing', 'Digital Marketing'],
  ['Data Analysis', 'Statistics', 'Data Visualization'],
  ['REST APIs', 'GraphQL', 'gRPC', 'API Design'],
];

export const SKILLS = [];
const byName = new Map();
for (const [category, list] of Object.entries(RAW)) {
  for (const entry of list) {
    const forms = entry.split('|');
    const name = forms[0].replace(/^=/, '');
    const skill = { name, category, forms, related: new Set() };
    SKILLS.push(skill);
    byName.set(name, skill);
  }
}
for (const fam of FAMILIES) {
  for (const a of fam) {
    const sa = byName.get(a);
    if (!sa) continue;
    for (const b of fam) if (a !== b && byName.has(b)) sa.related.add(b);
  }
}
export const getSkill = (name) => byName.get(name);

export const SOFT_SKILLS = [
  'Communication|Communication Skills|Communicate', 'Leadership|Led|Leading', 'Teamwork|Collaboration|Collaborative|Collaborated',
  'Problem Solving|Problem-solving|Troubleshooting', 'Critical Thinking', 'Time Management|Prioritization',
  'Adaptability|Adaptable|Flexibility', 'Attention to Detail|Detail-oriented', 'Organizational Skills|Organized|Organization',
  'Interpersonal Skills|Interpersonal', 'Mentoring|Mentored|Coaching|Coached', 'Presentation Skills|Presentations|Public Speaking',
  'Negotiation|Negotiated', 'Creativity|Creative', 'Analytical Skills|Analytical', 'Self-motivated|Self-starter|Proactive',
  'Multitasking', 'Decision Making|Decision-making', 'Conflict Resolution', 'Customer Focus|Customer-centric|Customer-focused',
  'Ownership', 'Cross-functional|Cross-functional Collaboration', 'Empathy', 'Accountability', 'Initiative',
].map((e) => { const forms = e.split('|'); return { name: forms[0], forms }; });

export const ACTION_VERBS = new Set(`accelerated accomplished achieved acquired adapted addressed administered advanced
advised advocated analyzed annotated applied appointed architected arranged assembled assessed audited authored automated
balanced boosted brainstormed budgeted built calculated captured catalogued centralized chaired championed charted
clarified classified coached collaborated collected combined commissioned communicated compiled completed composed
computed conceived conceptualized conducted configured consolidated constructed consulted contributed controlled
converted coordinated created cultivated customized cut debugged decreased defined delegated delivered demonstrated
deployed designed detected determined developed devised diagnosed directed discovered doubled drafted drove edited
educated eliminated enabled enforced engineered enhanced established estimated evaluated examined exceeded executed
expanded expedited experimented explored facilitated finalized fixed forecasted formalized formulated founded generated
grew guided halved handled headed hired identified implemented improved increased influenced informed initiated innovated
inspected installed instituted instructed integrated interpreted interviewed introduced invented investigated launched
led leveraged lowered maintained managed mapped marketed maximized measured mentored merged migrated minimized
mobilized modeled modernized monitored motivated navigated negotiated optimized orchestrated organized originated
outperformed overhauled oversaw partnered performed persuaded piloted pioneered planned prepared presented prioritized
produced programmed promoted proposed prototyped provided published qualified quantified raised ranked realized
rebuilt recommended reconciled recruited redesigned reduced refactored refined reengineered regulated rehabilitated
reorganized repaired replaced reported represented researched resolved restructured revamped reviewed revised
revitalized saved scaled scheduled screened secured segmented selected served shaped shipped simplified solved
sourced spearheaded specified standardized steered streamlined strengthened structured supervised surpassed
synthesized systematized tested trained transformed translated tripled troubleshot tuned uncovered unified upgraded
utilized validated verified visualized won wrote`.split(/\s+/));

export const WEAK_PHRASES = ['responsible for', 'duties included', 'duties include', 'worked on', 'helped with', 'helped to',
  'assisted with', 'assisted in', 'involved in', 'participated in', 'tasked with', 'in charge of', 'familiar with',
  'exposure to', 'various tasks'];

export const CLICHES = ['team player', 'hard worker', 'hard-working', 'hardworking', 'go-getter', 'synergy', 'think outside the box',
  'results-driven', 'results-oriented', 'detail oriented', 'self-starter', 'dynamic individual', 'passionate about',
  'proven track record', 'best of breed', 'go-to person', 'value add', 'out of the box', 'highly motivated', 'motivated individual'];
