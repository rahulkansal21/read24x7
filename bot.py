import os, json, time, datetime
from concurrent.futures import ThreadPoolExecutor
import google.generativeai as genai
import firebase_admin
from firebase_admin import credentials, firestore
from fpdf import FPDF

genai.configure(api_key=os.environ["GEMINI_API_KEY"])
model = genai.GenerativeModel("gemini-3.5-flash-lite")

cred_dict = json.loads(os.environ["FIREBASE_SERVICE_ACCOUNT"])
firebase_admin.initialize_app(credentials.Certificate(cred_dict))
db = firestore.client()

STATE_FILE = "bot_state.json"
with open(STATE_FILE, "r", encoding="utf-8") as f:
    state = json.load(f) if os.path.exists(STATE_FILE) else {"part": 1}
part_num = state.get("part", 1)
today_str = datetime.datetime.now().strftime("%d %b %Y")

SUBJECTS = [
    "History", "Indian Polity", "Geography", "Economics",
    "Static GK", "General Science", "Daily Current Affairs"
]

# Change to "read24x7/pdfs" ONLY if Vercel Root Directory is set to repo root with a subfolder
PDF_DIR = "pdfs"
os.makedirs(PDF_DIR, exist_ok=True)

def make_pdf(filename, title, subtitle, notes_list):
    pdf = FPDF()
    pdf.set_margins(15, 15, 15)
    pdf.add_page()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.set_fill_color(29, 59, 139)
    pdf.rect(0, 0, 210, 28, 'F')
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 15)
    pdf.set_xy(15, 7)
    pdf.cell(180, 7, title.encode('latin-1', 'replace').decode('latin-1'))
    pdf.set_font("Helvetica", "", 10)
    pdf.set_xy(15, 15)
    pdf.cell(180, 6, f"{subtitle} | read24x7.vercel.app".encode('latin-1', 'replace').decode('latin-1'))
    pdf.set_xy(15, 34)

    for idx, item in enumerate(notes_list, 1):
        pdf.set_x(15)
        pdf.set_text_color(217, 43, 43)
        pdf.set_font("Helvetica", "B", 11)
        pdf.multi_cell(180, 6, f"{idx}. {item.get('topic', '')}".encode('latin-1', 'replace').decode('latin-1'))
        pdf.set_x(15)
        pdf.set_text_color(25, 25, 25)
        pdf.set_font("Helvetica", "", 10)
        pdf.multi_cell(180, 5.5, f"EN: {item.get('en', '')}".encode('latin-1', 'replace').decode('latin-1'))
        pdf.set_x(15)
        pdf.multi_cell(180, 5.5, f"HI (Hinglish): {item.get('hi', '')}".encode('latin-1', 'replace').decode('latin-1'))
        pdf.ln(3)
    pdf.output(filename)

def process_subject(subj):
    prompt = f"""Create SSC CGL, CHSL & Railway exam revision notes and 10 MCQs for: {subj} (Part {part_num}, Date: {today_str}).
    Return ONLY valid JSON:
    {{"summary":"2-line crisp overview","notes":[{{"topic":"Title","en":"Detailed exam fact in English","hi":"Same fact in simple Hinglish"}}],"quiz":[{{"q":"Question","options":["A","B","C","D"],"ans":0}}]}}
    Include 8 notes and 10 MCQs (ans is 0-3)."""
    try:
        res = model.generate_content(prompt)
        raw = res.text.strip().removeprefix("```json").removesuffix("```").strip()
        data = json.loads(raw, strict=False)
        safe_name = subj.lower().replace(" ", "_")
        pdf_rel = f"pdfs/{safe_name}_part_{part_num}.pdf"
        title = f"{subj} — Part {part_num}"
        sub_label = f"Date: {today_str}" if subj == "Daily Current Affairs" else f"Daily Series • Part {part_num} ({today_str})"
        make_pdf(os.path.join(PDF_DIR, f"{safe_name}_part_{part_num}.pdf"), title, sub_label, data.get("notes", []))
        db.collection("submissions").add({
            "type": "book",
            "status": "approved",
            "title": title,
            "author": "Read24x7 AI Bot",
            "category": subj,
            "description": data.get("summary", f"Bilingual Notes + 10 MCQs ({today_str})"),
            "pdfLink": "https://read24x7.vercel.app/" + pdf_rel,
            "quiz": data.get("quiz", []),
            "isDailySeries": True,
            "part": part_num,
            "submittedBy": "@read24x7bot",
            "createdAt": int(time.time() * 1000)
        })
        print(f"Done: {title}")
    except Exception as e:
        print(f"Error in {subj}: {e}")

def update_govt_exams():
    prompt = f"""List 8 major active/upcoming Indian Government Job & Entrance Exams around {today_str} (SSC, Railway RRB, IBPS/SBI Banking, HSSC/State PCS, UPSC, Defence).
    Return ONLY valid JSON array:
    [{{"exam":"Exam Name","org":"Conducting Body (e.g. SSC, RRB, HSSC)","posts":"Approx Vacancies & Posts","qualification":"10th / 12th / Graduate","lastDate":"Expected or Official Last Date","status":"Apply Online / Upcoming","officialUrl":"Official portal URL like https://ssc.gov.in"}}]"""
    try:
        res = model.generate_content(prompt)
        raw = res.text.strip().removeprefix("```json").removesuffix("```").strip()
        exams = json.loads(raw, strict=False)
        db.collection("site_meta").document("govt_exams").set({"list": exams, "updatedAt": today_str})
        print("Updated Govt Exams Board!")
    except Exception as e:
        print(f"Exam update error: {e}")

with ThreadPoolExecutor(max_workers=3) as executor:
    executor.map(process_subject, SUBJECTS)

update_govt_exams()
state["part"] = part_num + 1
with open(STATE_FILE, "w", encoding="utf-8") as f:
    json.dump(state, f)
