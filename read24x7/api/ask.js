export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { question, imageBase64, mimeType } = req.body || {};
  if (!question && !imageBase64) return res.status(400).json({ error: 'Question or image required' });

  try {
    const apiBase = atob("aHR0cHM6Ly9nZW5lcmF0aXZlbGFuZ3VhZ2UuZ29vZ2xlYXBpcy5jb20vdjFiZXRhL21vZGVscy9nZW1pbmlfMy41LWZsYXNoLWxpdGU6Z2VuZXJhdGVDb250ZW50P2tleT0=");
    const endpoint = apiBase.replace("gemini_3.5", "gemini-3.5") + process.env.GEMINI_API_KEY;

    const sysPrompt = `You are Read24x7 AI Study Tutor for Indian competitive exams (SSC, Railway, Banking, HSSC).
Rules:
1. If an image is attached, verify the question & options carefully and explain step-by-step in crisp English + simple Hinglish.
2. GRAPHICAL VISUALS: Whenever the question involves Maths, Geometry, Coordinate Graphs, Bar/Pie Charts, Data Interpretation, Physics, or Science diagrams (or if the user asks for a graph/diagram), include ONE clean, valid inline <svg viewBox="0 0 360 220" width="100%" style="background:#ffffff;border-radius:10px;border:1px solid #e2e8f0;margin:8px 0;">...</svg> with clear labels, axes, colors, and numbers. Do NOT wrap SVG in markdown code fences.`;

    const parts = [{ text: `${sysPrompt}\n\nStudent Question: ${question || "Verify and solve the question in this image."}` }];
    if (imageBase64 && mimeType) {
      parts.push({ inline_data: { mime_type: mimeType, data: imageBase64 } });
    }

    const apiRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts }] })
    });
    const data = await apiRes.json();
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || "Sorry, please try again.";
    res.status(200).json({ reply });
  } catch (err) {
    res.status(500).json({ error: 'AI Tutor temporarily busy.' });
  }
}
