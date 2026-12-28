---
'@core-ai/google-genai': patch
---

Let Gemini continue a conversation in which another provider's model called a tool. Gemini 3 rejected such requests with a 400 for a missing `thought_signature`; these calls now carry Google's documented placeholder signature.
