export async function generateContent({ topic, platform, tone, audience, length, language, format, ragContext }) {
  const contextSnippet = ragContext.map((c, i) => `[Source ${i+1}: ${c.title} (${c.source}) -> ${c.snippet}]`).join('\n');
  
  const systemPrompt = `You are TrendPulse AI Content Engine.
Strict Grounding Rules:
- Base all claims and facts ONLY on the retrieved trend context below.
- Do NOT fabricate stats, quotes, or sources.
- Format specifically for platform: ${platform}.
- Tone: ${tone}. Target Audience: ${audience}. Language: ${language || 'English'}. Length: ${length}.`;

  const userPrompt = `Topic: ${topic}
Retrieved Context:
${contextSnippet}

Create a ready-to-publish ${platform} post based ONLY on this context. Include 2-3 relevant hashtags.`;

  // 1. Google Gemini API
  if (process.env.GEMINI_API_KEY) {
    try {
      const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }]
        })
      });
      const data = await resp.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return { text, provider: 'gemini' };
    } catch (e) {
      console.warn('Gemini API Error, falling back:', e.message);
    }
  }

  // 2. OpenAI API
  if (process.env.OPENAI_API_KEY) {
    try {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ],
          temperature: 0.3
        })
      });
      const data = await resp.json();
      const text = data?.choices?.[0]?.message?.content;
      if (text) return { text, provider: 'openai' };
    } catch (e) {
      console.warn('OpenAI API Error, falling back:', e.message);
    }
  }

  // 3. Fallback deterministic generator grounded strictly on RAG context
  const primarySource = ragContext[0];
  const secondarySource = ragContext[1] || ragContext[0];
  
  let fallbackPost = '';
  if (platform === 'twitter') {
    fallbackPost = `Trending in Tech: ${primarySource.title}\n\nKey finding: ${primarySource.snippet}\n\nVia @${primarySource.source} #AI #Innovation #TechTrends`;
  } else if (platform === 'linkedin') {
    fallbackPost = `Exciting developments in ${topic} today.\n\nAccording to recent reports from ${primarySource.source}, ${primarySource.snippet}\n\nKey takeaways:\n• ${primarySource.title}\n• Industry relevance: Verified across ${ragContext.length} real-time sources.\n\nHow is your team adapting to this shift?\n\n#Technology #${topic.replace(/\s+/g, '')} #Innovation`;
  } else {
    fallbackPost = `**${topic} Analysis**\n\n${primarySource.snippet}\n\nAdditional grounding from ${secondarySource.source}: "${secondarySource.title}".\n\nVerified via TrendPulse RAG Pipeline.`;
  }

  return { text: fallbackPost, provider: 'grounded-template-engine' };
}