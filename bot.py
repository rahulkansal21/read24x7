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
if os.path.exists(STATE_FILE):
    with open(STATE_FILE, "r", encoding="utf-8") as f:
        state = json.load(f)
else:
    state = {"part": 1}

part_num = int(state.get("part", 1))
today_str = datetime.datetime.now().strftime("%d %b %Y")

SUBJECTS = [
    "History", "Indian Polity", "Geography", "Economics",
    "Static GK", "General Science", "Daily Current Affairs"
]

# Repo layout stores PDFs under read24x7/pdfs/ and serves them at /pdfs/<file>.pdf
PDF_DIR = "read24x7/pdfs"
os.makedirs(PDF_DIR, exist_ok=True)

def sanitize_latin1(text):
    s = str(text or "")
    replacements = {
        "\u2014": "-",   # em-dash
        "\u2013": "-",   # en-dash
        "\u2022": "*",   # bullet
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u20b9": "Rs. ",
    }
    for k, v in replacements.items():
        s = s.replace(k, v)
    return s.encode("latin-1", "replace").decode("latin-1")

def make_pdf(filename, title, subtitle, notes_list):
    pdf = FPDF()
    pdf.set_margins(15, 15, 15)
    pdf.add_page()
    pdf.set_auto_page_break(auto=True, margin=15)

    pdf.set_fill_color(29, 59, 139)
    pdf.rect(0, 0, 210, 28, "F")
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 15)
    pdf.set_xy(15, 7)
    pdf.cell(180, 7, sanitize_latin1(title))

    pdf.set_font("Helvetica", "", 10)
    pdf.set_xy(15, 15)
    pdf.cell(180, 6, sanitize_latin1(f"{subtitle} | read24x7.vercel.app"))
    pdf.set_xy(15, 34)

    for idx, item in enumerate(notes_list, 1):
        pdf.set_x(15)
        pdf.set_text_color(217, 43, 43)
        pdf.set_font("Helvetica", "B", 11)
        pdf.multi_cell(180, 6, sanitize_latin1(f"{idx}. {item.get('topic', '')}"))

        pdf.set_x(15)
        pdf.set_text_color(25, 25, 25)
        pdf.set_font("Helvetica", "", 10)
        pdf.multi_cell(180, 5.5, sanitize_latin1(f"EN: {item.get('en', '')}"))

        pdf.set_x(15)
        pdf.multi_cell(180, 5.5, sanitize_latin1(f"HI (Hinglish): {item.get('hi', '')}"))
        pdf.ln(3)

    pdf.output(filename)

def process_subject(subj):
    prompt = f"""Create SSC CGL, CHSL & Railway exam revision notes and 10 MCQs for: {subj} (Part {part_num}, Date: {today_str}).
    Return ONLY valid JSON:
    {{"summary":"2-line crisp overview","notes":[{{"topic":"Title","en":"Detailed exam fact in English","hi":"Same fact in simple Hinglish"}}],"quiz":[{{"q":"Question","options":["A","B","C","D"],"ans":0,"exp":"Concise 1-2 line explanation with key exam fact"}}]}}
    Include 8 notes and 10 MCQs (ans is 0-3, exp is mandatory for every MCQ)."""
    try:
        res = model.generate_content(prompt)
        raw = res.text.strip().removeprefix("```json").removesuffix("```").strip()
        data = json.loads(raw, strict=False)

        safe_name = subj.lower().replace(" ", "_")
        pdf_rel = f"pdfs/{safe_name}_part_{part_num}.pdf"
        title = f"{subj} - Part {part_num}"
        sub_label = (
            f"Date: {today_str}"
            if subj == "Daily Current Affairs"
            else f"Daily Series * Part {part_num} ({today_str})"
        )

        make_pdf(
            os.path.join(PDF_DIR, f"{safe_name}_part_{part_num}.pdf"),
            title,
            sub_label,
            data.get("notes", []),
        )

        quiz_list = []
        for q in data.get("quiz", []):
            if not isinstance(q, dict):
                continue
            opts = q.get("options") or []
            ans = int(q.get("ans", 0))
            exp = str(q.get("exp") or q.get("explanation") or "").strip()
            if not exp and opts and 0 <= ans < len(opts):
                exp = f"Correct answer is {opts[ans]}."
            quiz_list.append({
                "q": str(q.get("q", "")).strip(),
                "options": [str(o) for o in opts[:4]],
                "ans": ans,
                "exp": exp,
            })

        db.collection("submissions").add({
            "type": "book",
            "status": "approved",
            "title": title,
            "author": "Read24x7 AI Bot",
            "category": subj,
            "description": data.get("summary", f"Bilingual Notes + 10 MCQs ({today_str})"),
            "pdfLink": "https://read24x7.vercel.app/" + pdf_rel,
            "quiz": quiz_list,
            "isDailySeries": True,
            "part": part_num,
            "submittedBy": "@read24x7bot",
            "createdAt": int(time.time() * 1000),
        })
        print(f"Done: {title}")
        return True
    except Exception as e:
        print(f"Error in {subj}: {e}")
        return False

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
    results = list(executor.map(process_subject, SUBJECTS))

update_govt_exams()

if any(results):
    state["part"] = part_num + 1
    with open(STATE_FILE, "w", encoding="utf-8") as f:
        json.dump(state, f, indent=2)
else:
    print("No subjects succeeded; keeping bot_state.json unchanged.")
