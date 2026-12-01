// Invented people, for testing resume reading: five outside technology and two inside it.
// Phone numbers and addresses are made up.
import { Document, Packer, Paragraph } from "docx";
import PDFDocument from "pdfkit";

export interface SampleResume {
  id: string;
  type: "pdf" | "docx";
  /** Personal details that must not reach the model. */
  private: string[];
  /** Skills a reader should find (matched loosely, ignoring case). */
  expect: string[];
  text: string;
}

const header = (name: string, handle: string, phone: string, address: string) =>
  `${name}\n${handle}@example.com | ${phone}\n${address}\nDate of Birth: 14 March 1994\n`;

export const sampleResumes: SampleResume[] = [
  {
    id: "accountant",
    type: "pdf",
    private: ["Priya Sharma", "priya.sharma", "98765 43210", "Shivaji Nagar", "411005"],
    expect: ["tally", "gst", "excel"],
    text:
      header("Priya Sharma", "priya.sharma", "+91 98765 43210", "12, Ganesh Road, Shivaji Nagar, Pune - 411005") +
      `PROFESSIONAL SUMMARY
Accountant with 5 years in a trading company, handling books and tax filing.
EXPERIENCE
Senior Accounts Executive, 2021 - present
- Maintain ledgers in Tally Prime and close monthly accounts.
- File GST returns (GSTR-1 and GSTR-3B) and reconcile input tax credit.
- Prepare bank reconciliation statements and MIS reports in Microsoft Excel using pivot tables.
- Manage accounts payable and receivable for 200 vendors.
Accounts Assistant, 2019 - 2021
- Voucher entry, petty cash and TDS calculation.
EDUCATION
B.Com, Savitribai Phule Pune University, 2019
`,
  },
  {
    id: "recruiter",
    type: "docx",
    private: ["Rahul Verma", "rahul.verma", "91234 56789", "Sector 21", "122016"],
    expect: ["recruit", "source", "interview"],
    text:
      header("Rahul Verma", "rahul.verma", "91234 56789", "Flat 4B, Sector 21, Gurugram 122016") +
      `OBJECTIVE
HR professional focused on hiring for sales and operations teams.
WORK EXPERIENCE
Talent Acquisition Executive, 2022 - present
- Full-cycle recruitment for 15 open positions a month.
- Source candidates on job portals and LinkedIn, and screen resumes.
- Schedule and conduct first-round interviews; negotiate offers.
- Run onboarding and induction sessions.
HR Intern, 2021
- Maintained employee records and attendance, supported payroll.
EDUCATION
MBA (Human Resources), 2021
`,
  },
  {
    id: "sales",
    type: "pdf",
    private: ["Imran Qureshi", "imran.q", "99887 76655", "Model Colony"],
    expect: ["sales", "negotiat", "customer"],
    text:
      header("Imran Qureshi", "imran.q", "99887 76655", "House 7, Model Colony, Nagpur 440010") +
      `SUMMARY
Field sales executive in consumer goods for 4 years.
EXPERIENCE
Territory Sales Executive, 2020 - 2024
- Visited 40 retail shops daily and achieved monthly sales targets.
- Cold calling and lead generation for new distributors.
- Negotiated credit terms and collected payments.
- Recorded orders and follow-ups in Salesforce.
- Handled customer complaints and built long-term relationships.
EDUCATION
HSC, Commerce, 2019
`,
  },
  {
    id: "nurse",
    type: "docx",
    private: ["Mary Joseph", "mary.joseph", "90000 11223", "Hill View"],
    expect: ["patient", "medication", "infection"],
    text:
      header("Mary Joseph", "mary.joseph", "90000 11223", "Hill View Apartment, MG Road, Kochi 682016") +
      `PROFILE
Registered staff nurse with experience in a 150-bed hospital.
EXPERIENCE
Staff Nurse, Medical Ward, 2019 - present
- Patient care and monitoring of vital signs for up to 12 patients per shift.
- Medication administration and IV cannulation.
- Follow infection control procedures and maintain nursing records.
- Educate patients and families before discharge.
EDUCATION
B.Sc Nursing, 2019. Basic Life Support certified.
`,
  },
  {
    id: "teacher",
    type: "pdf",
    private: ["Sunita Patil", "sunita.patil", "98200 45678", "Laxmi Society"],
    expect: ["lesson", "classroom", "assessment"],
    text:
      header("Sunita Patil", "sunita.patil", "98200 45678", "A-12 Laxmi Society, Thane West 400601") +
      `ABOUT
Primary school teacher with 8 years of classroom experience.
EXPERIENCE
Class Teacher, Grades 3 and 4, 2016 - present
- Plan lessons for English and Environmental Studies.
- Classroom management for 35 students.
- Design assessments, give feedback and keep progress reports.
- Hold parent-teacher meetings and organise school events.
- Teach with smart boards and Google Classroom.
EDUCATION
B.Ed, 2016; B.A. English, 2014
`,
  },
  {
    id: "developer",
    type: "pdf",
    private: ["Arjun Nair", "arjun.nair", "97000 12345", "Indiranagar"],
    expect: ["javascript", "react", "sql"],
    text:
      header("Arjun Nair", "arjun.nair", "97000 12345", "45, 2nd Cross Road, Indiranagar, Bengaluru 560038") +
      `SUMMARY
Web developer with 3 years of experience.
EXPERIENCE
Software Developer, 2022 - present
- Build web apps with JavaScript, TypeScript and React.
- Write REST APIs in Node.js and SQL queries on PostgreSQL.
- Use Git, code review and automated tests.
EDUCATION
B.E. Computer Engineering, 2022
Profile: github.com/arjun-example
`,
  },
  {
    id: "support-engineer",
    type: "docx",
    private: ["Neha Gupta", "neha.gupta", "93333 44455", "Civil Lines"],
    expect: ["network", "windows", "troubleshoot"],
    text:
      header("Neha Gupta", "neha.gupta", "93333 44455", "22 Civil Lines, Kanpur 208001") +
      `PROFILE
IT support engineer supporting 300 office users.
EXPERIENCE
Desktop Support Engineer, 2021 - present
- Troubleshoot Windows, printers and Microsoft 365.
- Manage user accounts in Active Directory.
- Basic networking: routers, switches and Wi-Fi.
- Log and close tickets within service levels.
EDUCATION
Diploma in Information Technology, 2020
`,
  },
];

export async function buildFile(sample: SampleResume): Promise<Uint8Array> {
  if (sample.type === "docx") {
    const document = new Document({
      sections: [{ children: sample.text.split("\n").map((line) => new Paragraph(line)) }],
    });
    return new Uint8Array(await Packer.toBuffer(document));
  }
  const pdf = new PDFDocument();
  const parts: Buffer[] = [];
  pdf.on("data", (part: Buffer) => parts.push(part));
  const done = new Promise<void>((resolve) => pdf.on("end", () => resolve()));
  pdf.fontSize(10).text(sample.text);
  pdf.end();
  await done;
  return new Uint8Array(Buffer.concat(parts));
}

/** A file with a drawing and no text, like a scanned page. */
export async function buildScan(): Promise<Uint8Array> {
  const pdf = new PDFDocument();
  const parts: Buffer[] = [];
  pdf.on("data", (part: Buffer) => parts.push(part));
  const done = new Promise<void>((resolve) => pdf.on("end", () => resolve()));
  pdf.rect(40, 40, 500, 700).stroke();
  pdf.end();
  await done;
  return new Uint8Array(Buffer.concat(parts));
}
