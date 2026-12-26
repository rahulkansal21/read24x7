export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { question, imageBase64, mimeType } = req.body || {};
  if (!question && !imageBase64) return res.status(400).json({ error: 'Question or image required' });

  try {
    const apiBase = atob("aHR0cHM6Ly9nZW5lcmF0aXZlbGFuZ3VhZ2UuZ29vZ2xlYXBpcy5jb20vdjFiZXRhL21vZGVscy9nZW1pbmlfMy41LWZsYXNoLWxpdGU6Z2VuZXJhdGVDb250ZW50P2tleT0=");
    const endpoint = apiBase.replace("gemini_3.5", "gemini-3.5") + process.env.GEMINI_API_KEY;

    const parts = [{
      text: `You are Read24x7 AI Study Tutor for Indian competitive exams (SSC, Railway, Banking, HSSC). If an image is attached, read the question carefully, verify the correct option/answer, and explain step-by-step in clear English + simple Hinglish:\n\nStudent Note: ${question || "Solve and verify the question in this image."}`
    }];

    if (imageBase64 && mimeType) {
      parts.push({ inline_data: { mime_type: mimeType, data: imageBase64 } });
    }

    const apiRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts }] })
    });
    const data = await apiRes.json();
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || "Sorry, image clear nahi hai ya dobara try karein.";
    res.status(200).json({ reply });
  } catch (err) {
    res.status(500).json({ error: 'AI Tutor temporarily busy.' });
  }
}
