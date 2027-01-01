import os, re, json, time, datetime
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

SITE_URL = "https://read24x7.vercel.app"

DEFAULT_STATE = {"part": 14, "jee_day": 1, "neet_day": 2}
STATE_FILE = "bot_state.json"
if os.path.exists(STATE_FILE):
    with open(STATE_FILE, "r", encoding="utf-8") as f:
        loaded_state = json.load(f)
    state = {**DEFAULT_STATE, **(loaded_state if isinstance(loaded_state, dict) else {})}
else:
    state = dict(DEFAULT_STATE)

part_num = int(state.get("part", DEFAULT_STATE["part"]))
jee_day = int(state.get("jee_day", DEFAULT_STATE["jee_day"]))
neet_day = int(state.get("neet_day", DEFAULT_STATE["neet_day"]))
today_str = datetime.datetime.now().strftime("%d %b %Y")
today_iso = datetime.datetime.now().strftime("%Y-%m-%d")

SUBJECTS = [
    "History", "Indian Polity", "Geography", "Economics",
    "Static GK", "General Science", "Daily Current Affairs"
]

JEE_NEET_SPECS = [
    {
        "track": "jee",
        "json_path": "read24x7/jee-daily.json",
        "day": jee_day,
        "subjects": ["Physics", "Chemistry", "Maths"],
        "focus": "JEE Main & Advanced (Class 11 first, then Class 12)",
    },
    {
        "track": "neet",
        "json_path": "read24x7/neet-daily.json",
        "day": neet_day,
        "subjects": ["Physics", "Chemistry", "Biology"],
        "focus": "NEET UG (NCERT line-by-line + numericals + assertions)",
    },
]

# Repo layout stores PDFs under read24x7/pdfs/ and serves them at /pdfs/<file>.pdf
PDF_DIR = "read24x7/pdfs"
os.makedirs(PDF_DIR, exist_ok=True)


def clean_plain_url(raw_url: str, fallback_rel_path: str = "") -> str:
    s = (raw_url or "").strip()
    md = re.search(r"\[[^\]]*\]\((https?://[^)\s]+)\)", s)
    if md:
        s = md.group(1)
    urls = re.findall(r"https?://[^\s\]\)]+", s)
    if urls:
        s = urls[-1]
    s = s.strip("[]()<>\"' ")
    if s.startswith("http://") or s.startswith("https://"):
        return s
    rel = fallback_rel_path.lstrip("/")
    return f"{SITE_URL}/{rel}" if rel else ""


def strip_code_fences(raw: str) -> str:
    s = (raw or "").strip()
    if s.startswith("```"):
        lines = s.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        s = "\n".join(lines).strip()
    return s


def parse_gemini_json(raw_text: str):
    cleaned = strip_code_fences(raw_text)
    first_obj = cleaned.find("{")
    first_arr = cleaned.find("[")
    starts = [i for i in (first_obj, first_arr) if i != -1]
    if starts:
        start = min(starts)
        end_obj = cleaned.rfind("}")
        end_arr = cleaned.rfind("]")
        end = max(end_obj, end_arr)
        if end > start:
            cleaned = cleaned[start:end + 1]

    try:
        return json.loads(cleaned, strict=False)
    except json.JSONDecodeError:
        fixed = re.sub(r'\\(?!["\\/bfnrtu])', r'\\\\', cleaned)
        return json.loads(fixed, strict=False)


def generate_json_with_retry(prompt: str, retries: int = 2):
    last_err = None
    for attempt in range(retries + 1):
        res = model.generate_content(
            prompt,
            generation_config={"temperature": 0.3},
        )
        try:
            return parse_gemini_json(res.text)
        except Exception as e:
            last_err = e
            if attempt < retries:
                time.sleep(1.5)
    raise last_err


def sanitize_latin1(text):
    s = str(text or "")
    replacements = {
        "\u2014": "-",
        "\u2013": "-",
        "\u2022": "*",
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u20b9": "Rs. ",
        "\u0394": "Delta ",
        "\u221d": " prop. ",
        "\u2192": "->",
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


def make_track_pdf(filename, entry):
    pdf = FPDF()
    pdf.set_margins(15, 15, 15)
    pdf.add_page()
    pdf.set_auto_page_break(auto=True, margin=15)

    pdf.set_fill_color(217, 43, 43)
    pdf.rect(0, 0, 210, 28, "F")
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 14)
    pdf.set_xy(15, 7)
    title = f"{entry.get('track', '').upper()} Day {entry.get('day')} - {entry.get('topic', '')}"
    pdf.cell(180, 7, sanitize_latin1(title))

    pdf.set_font("Helvetica", "", 10)
    pdf.set_xy(15, 15)
    pdf.cell(180, 6, sanitize_latin1(f"{entry.get('titleEn', '')} | {today_str} | read24x7.vercel.app"))
    pdf.set_xy(15, 34)

    for c_idx, c in enumerate(entry.get("concepts", []), 1):
        pdf.set_x(15)
        pdf.set_text_color(29, 59, 139)
        pdf.set_font("Helvetica", "B", 11)
        pdf.multi_cell(180, 6, sanitize_latin1(f"Concept {c_idx}"))
        pdf.set_x(15)
        pdf.set_text_color(25, 25, 25)
        pdf.set_font("Helvetica", "", 10)
        pdf.multi_cell(180, 5.5, sanitize_latin1(f"EN: {c.get('en', '')}"))
        pdf.set_x(15)
        pdf.multi_cell(180, 5.5, sanitize_latin1(f"Hinglish: {c.get('hinglish', '')}"))
        pdf.ln(2)

    if entry.get("formulas"):
        pdf.set_x(15)
        pdf.set_text_color(217, 43, 43)
        pdf.set_font("Helvetica", "B", 11)
        pdf.multi_cell(180, 6, "Key Formulas")
        for f_item in entry["formulas"]:
            pdf.set_x(15)
            pdf.set_text_color(25, 25, 25)
            pdf.set_font("Helvetica", "", 10)
            pdf.multi_cell(180, 5.5, sanitize_latin1(f"- {f_item.get('label', '')}: {f_item.get('expr', '')} ({f_item.get('note', '')})"))
        pdf.ln(2)

    if entry.get("numericals"):
        pdf.set_x(15)
        pdf.set_text_color(217, 43, 43)
        pdf.set_font("Helvetica", "B", 11)
        pdf.multi_cell(180, 6, "Solved Numericals")
        for n_idx, n in enumerate(entry["numericals"], 1):
            pdf.set_x(15)
            pdf.set_text_color(25, 25, 25)
            pdf.set_font("Helvetica", "B", 10)
            pdf.multi_cell(180, 5.5, sanitize_latin1(f"Q{n_idx}: {n.get('questionEn', '')}"))
            pdf.set_font("Helvetica", "", 9.5)
            pdf.set_x(15)
            pdf.multi_cell(180, 5, sanitize_latin1(f"Hinglish: {n.get('questionHi', '')}"))
            for st in n.get("steps", []):
                pdf.set_x(18)
                pdf.multi_cell(177, 5, sanitize_latin1(f"* {st}"))
            pdf.set_x(15)
            pdf.multi_cell(180, 5.5, sanitize_latin1(f"Answer: {n.get('answer', '')} | Trap: {n.get('trap', '')}"))
            pdf.ln(2)

    pdf.output(filename)


def process_subject(subj):
    prompt = f"""Create SSC CGL, CHSL & Railway exam revision notes and 10 MCQs for: {subj} (Part {part_num}, Date: {today_str}).
    Avoid raw LaTeX backslashes inside JSON strings.
    Return ONLY valid JSON:
    {{"summary":"2-line crisp overview","notes":[{{"topic":"Title","en":"Detailed exam fact in English","hi":"Same fact in simple Hinglish"}}],"quiz":[{{"q":"Question","options":["A","B","C","D"],"ans":0,"exp":"Concise 1-2 line explanation with key exam fact"}}]}}
    Include 8 notes and 10 MCQs (ans is 0-3, exp is mandatory for every MCQ)."""
    try:
        data = generate_json_with_retry(prompt)
        if not isinstance(data, dict):
            raise ValueError("Expected JSON object")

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

        pdf_link = clean_plain_url(f"{SITE_URL}/{pdf_rel}", pdf_rel)

        db.collection("submissions").add({
            "type": "book",
            "status": "approved",
            "title": title,
            "author": "Read24x7 AI Bot",
            "category": subj,
            "description": data.get("summary", f"Bilingual Notes + 10 MCQs ({today_str})"),
            "pdfLink": pdf_link,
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


def process_jee_neet_track(spec):
    track = spec["track"]
    day_num = int(spec["day"])
    json_path = spec["json_path"]
    subjects_str = ", ".join(spec["subjects"])

    prompt = f"""Create a detailed daily bilingual ({track.upper()}) study note object starting from Day {day_num} ({spec["focus"]}, Subjects: {subjects_str}, Date: {today_iso}).
Avoid raw LaTeX backslashes like \\frac or \\theta inside JSON strings; use plain text math like (v^2 - u^2) / (2a).
Return ONLY valid JSON object:
{{
  "track": "{track}",
  "subject": "{spec["subjects"][0].lower()}",
  "classLevel": 11,
  "day": {day_num},
  "date": "{today_iso}",
  "topic": "Chapter/Topic Name",
  "titleEn": "English Title",
  "titleHi": "Hinglish/Hindi Title",
  "concepts": [
    {{"en": "Concept explanation in English", "hinglish": "Simple Hinglish explanation"}}
  ],
  "formulas": [
    {{"label": "Formula/Rule Name", "expr": "Equation or rule", "note": "Exam note"}}
  ],
  "numericals": [
    {{
      "level": "{track}_core",
      "questionEn": "Detailed numerical/assertion question in English",
      "questionHi": "Same question in Hinglish",
      "steps": ["Given: ...", "Formula: ...", "Calculation: ..."],
      "answer": "Final answer with unit",
      "trap": "Common mistake/trap"
    }}
  ],
  "quiz": [
    {{"q": "MCQ question", "options": ["A", "B", "C", "D"], "ans": 0, "exp": "Short explanation"}}
  ]
}}
Include 3 concepts, 3 formulas, 3 solved numericals, and 5 MCQs (ans 0-3)."""
    try:
        entry = generate_json_with_retry(prompt)
        if not isinstance(entry, dict):
            raise ValueError("Expected JSON object")

        entry["track"] = track
        entry["day"] = day_num
        entry["date"] = today_iso
        entry.setdefault("subject", spec["subjects"][0].lower())
        entry.setdefault("classLevel", 11)
        entry.setdefault("concepts", [])
        entry.setdefault("formulas", [])
        entry.setdefault("numericals", [])
        entry.setdefault("quiz", [])

        existing = []
        if os.path.exists(json_path):
            with open(json_path, "r", encoding="utf-8") as f:
                loaded = json.load(f)
                if isinstance(loaded, list):
                    existing = [x for x in loaded if int(x.get("day", -1)) != day_num]

        updated_list = [entry] + existing
        os.makedirs(os.path.dirname(json_path), exist_ok=True)
        with open(json_path, "w", encoding="utf-8") as f:
            json.dump(updated_list, f, indent=2, ensure_ascii=False)

        pdf_subdir = os.path.join(PDF_DIR, track)
        os.makedirs(pdf_subdir, exist_ok=True)

        pdf_name = f"{track}_day_{day_num}.pdf"
        pdf_full = os.path.join(pdf_subdir, pdf_name)
        make_track_pdf(pdf_full, entry)

        quiz_list = []
        for q in entry.get("quiz", []):
            if not isinstance(q, dict):
                continue
            opts = q.get("options") or []
            ans = int(q.get("ans", 0))
            exp = str(q.get("exp") or "").strip()
            if not exp and opts and 0 <= ans < len(opts):
                exp = f"Correct answer is {opts[ans]}."
            quiz_list.append({
                "q": str(q.get("q", "")).strip(),
                "options": [str(o) for o in opts[:4]],
                "ans": ans,
                "exp": exp,
            })

        pdf_rel = f"pdfs/{track}/{pdf_name}"
        pdf_link = clean_plain_url(f"{SITE_URL}/{pdf_rel}", pdf_rel)

        db.collection("submissions").add({
            "type": "book",
            "status": "approved",
            "title": f"{track.upper()} Day {day_num} - {entry.get('topic', 'Daily Notes')}",
            "author": "Read24x7 AI Bot",
            "category": track.upper(),
            "track": track,
            "day": day_num,
            "description": f"{entry.get('titleEn', '')} | Bilingual Notes + Numericals + Quiz ({today_str})",
            "pdfLink": pdf_link,
            "quiz": quiz_list,
            "isDailySeries": True,
            "submittedBy": "@read24x7bot",
            "createdAt": int(time.time() * 1000),
        })
        print(f"Done: {track.upper()} Day {day_num}")
        return True
    except Exception as e:
        print(f"Error in {track} Day {day_num}: {e}")
        return False


def update_govt_exams():
    prompt = f"""List 8 major active/upcoming Indian Government Job & Entrance Exams around {today_str} (SSC, Railway RRB, IBPS/SBI Banking, HSSC/State PCS, UPSC, Defence).
    Return ONLY valid JSON array:
    [{{"exam":"Exam Name","org":"Conducting Body (e.g. SSC, RRB, HSSC)","posts":"Approx Vacancies & Posts","qualification":"10th / 12th / Graduate","lastDate":"Expected or Official Last Date","status":"Apply Online / Upcoming","officialUrl":"[https://ssc.gov.in](https://ssc.gov.in)"}}]"""
    try:
        exams = generate_json_with_retry(prompt)
        if isinstance(exams, list):
            for item in exams:
                if isinstance(item, dict) and item.get("officialUrl"):
                    item["officialUrl"] = clean_plain_url(str(item["officialUrl"]))
        db.collection("site_meta").document("govt_exams").set({"list": exams, "updatedAt": today_str})
        print("Updated Govt Exams Board!")
    except Exception as e:
        print(f"Exam update error: {e}")


with ThreadPoolExecutor(max_workers=3) as executor:
    results = list(executor.map(process_subject, SUBJECTS))

track_results = {}
for spec in JEE_NEET_SPECS:
    ok = process_jee_neet_track(spec)
    track_results[spec["track"]] = ok
    if ok:
        state[f"{spec['track']}_day"] = int(spec["day"]) + 1

update_govt_exams()

if any(results) or any(track_results.values()):
    if any(results):
        state["part"] = part_num + 1
    with open(STATE_FILE, "w", encoding="utf-8") as f:
        json.dump(state, f, indent=2)
else:
    print("No subjects or tracks succeeded; keeping bot_state.json unchanged.")
