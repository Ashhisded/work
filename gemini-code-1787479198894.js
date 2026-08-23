export function validateContent(content, { platform, sources }) {
  const errors = [];
  const text = (content || '').trim();

  if (!text) {
    errors.push('Generated content is empty.');
  }

  if (platform === 'twitter' && text.length > 280) {
    errors.push(`Content exceeds 280 characters for Twitter/X (Length: ${text.length}).`);
  }

  if (platform === 'linkedin' && text.length > 3000) {
    errors.push('Content exceeds LinkedIn post character limits.');
  }

  if (!sources || sources.length === 0) {
    errors.push('Content lacks RAG source document grounding.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    characterCount: text.length,
    timestamp: new Date().toISOString()
  };
}