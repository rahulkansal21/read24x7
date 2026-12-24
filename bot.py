import os, json, time, datetime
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
    with open(STATE_FILE, "r") as f:
        state = json.load(f)
else:
    state = {"part": 1}

part_num = state.get("part", 1)
today_str = datetime.datetime.now().strftime("%d %b %Y")

SUBJECTS = [
    "History",
    "Indian Polity",
    "Geography",
    "Economics",
    "Static GK",
    "General Science",
    "Daily Current Affairs"
]

os.makedirs("read24x7/pdfs", exist_ok=True)

def make_pdf(filename, title, subtitle, notes_list):
    pdf = FPDF()
    pdf.set_margins(15, 15, 15)
    pdf.add_page()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.set_fill_color(44, 34, 30)
    pdf.rect(0, 0, 210, 28, 'F')
    pdf.set_text_color(255, 253, 249)
    pdf.set_font("Helvetica", "B", 15)
    pdf.set_xy(15, 7)
    pdf.cell(180, 7, title.encode('latin-1', 'replace').decode('latin-1'))
    pdf.set_font("Helvetica", "", 10)
    pdf.set_xy(15, 15)
    pdf.cell(180, 6, f"{subtitle} | read24x7.vercel.app".encode('latin-1', 'replace').decode('latin-1'))
    pdf.set_xy(15, 34)

    for idx, item in enumerate(notes_list, 1):
        pdf.set_x(15)
        pdf.set_text_color(139, 69, 19)
        pdf.set_font("Helvetica", "B", 11)
        head = f"{idx}. {item.get('topic', '')}".encode('latin-1', 'replace').decode('latin-1')
        pdf.multi_cell(180, 6, head)
        pdf.set_x(15)
        pdf.set_text_color(30, 30, 30)
        pdf.set_font("Helvetica", "", 10)
        en = f"EN: {item.get('en', '')}".encode('latin-1', 'replace').decode('latin-1')
        pdf.multi_cell(180, 5.5, en)
        pdf.set_x(15)
        hi = f"HI (Hinglish): {item.get('hi', '')}".encode('latin-1', 'replace').decode('latin-1')
        pdf.multi_cell(180, 5.5, hi)
        pdf.ln(3)

    pdf.output(filename)
for subj in SUBJECTS:
    print(f"Generating {subj} Part {part_num}...")
    prompt = f"""
    Create SSC CGL, CHSL & Railway exam revision notes and 10 MCQs for subject: {subj} (Part {part_num}, Date: {today_str}).
    Return ONLY valid JSON with this exact structure:
    {{
      "summary": "2-line crisp overview of today's part",
      "notes": [
        {{"topic": "Subtopic title", "en": "Detailed exam-oriented fact in English", "hi": "Same fact in simple Hindi written in English script (Hinglish) so standard PDF fonts render cleanly"}}
      ],
      "quiz": [
        {{"q": "Question in English / Hinglish", "options": ["Opt A", "Opt B", "Opt C", "Opt D"], "ans": 0}}
      ]
    }}
    Include 8 rich revision points in notes and 10 MCQs in quiz (ans is 0-3 index).
    """
    try:
        res = model.generate_content(prompt)
        raw = res.text.strip().removeprefix("```json").removesuffix("```").strip()
        data = json.loads(raw, strict=False)

        safe_name = subj.lower().replace(" ", "_")
        pdf_rel = f"pdfs/{safe_name}_part_{part_num}.pdf"
        pdf_full = f"read24x7/{pdf_rel}"
        title = f"{subj} — Part {part_num}"
        sub_label = f"Date: {today_str}" if subj == "Daily Current Affairs" else f"Daily Series • Part {part_num} ({today_str})"

        make_pdf(pdf_full, title, sub_label, data.get("notes", []))

        db.collection("submissions").add({
            "type": "book",
            "status": "approved",
            "title": title,
            "author": "read24x7 AI Bot",
            "category": subj,
            "description": data.get("summary", f"Bilingual Revision Notes + 10 MCQs ({today_str})"),
            "pdfLink": "https://" + "read24x7.vercel.app/" + pdf_rel,
            "quiz": data.get("quiz", []),
            "isDailySeries": True,
            "part": part_num,
            "submittedBy": "ai-bot",
            "createdAt": int(time.time() * 1000)
        })
        print(f"Published {title}!")
    except Exception as e:
        print(f"Error in {subj}: {e}")

    time.sleep(15)

state["part"] = part_num + 1
with open(STATE_FILE, "w") as f:
    json.dump(state, f)
