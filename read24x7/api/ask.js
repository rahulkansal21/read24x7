export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { question } = req.body || {};
  if (!question) return res.status(400).json({ error: 'Question required' });

  try {
    const apiBase = atob("aHR0cHM6Ly9nZW5lcmF0aXZlbGFuZ3VhZ2UuZ29vZ2xlYXBpcy5jb20vdjFiZXRhL21vZGVscy9nZW1pbmlfMy41LWZsYXNoLWxpdGU6Z2VuZXJhdGVDb250ZW50P2tleT0=");
    const endpoint = apiBase.replace("gemini_3.5", "gemini-3.5") + process.env.GEMINI_API_KEY;
    const apiRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: `You are Read24x7 AI Study Tutor for Indian competitive exams (SSC, Railway, Banking, HSSC) and general readers. Answer clearly in crisp English + simple Hinglish bullet points:\n\nStudent Question: ${question}`
          }]
        }]
      })
    });
    const data = await apiRes.json();
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || "Sorry, please try asking again.";
    res.status(200).json({ reply });
  } catch (err) {
    res.status(500).json({ error: 'AI Tutor temporarily busy.' });
  }
}
