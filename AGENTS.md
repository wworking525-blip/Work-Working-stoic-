# Permanent Project Rules (STOIC Anatomy)

Always follow these 6 rules in every chat and every code change:

1. **Simple English Always**
   - Explain every plan, fix, and test result in plain, everyday English like talking to a non-coder.
   - Avoid complex coding jargon.

2. **Mobile-First Speed**
   - Every screen must load fast, scroll smoothly, and fit cleanly on a 390px phone screen.
   - Zero overlapping buttons, zero sticky or frozen scrolling, and zero heavy clutter.

3. **3D Performance Guardrails**
   - Never load giant 3D models all at once on startup; lazy-load 3D assets only when the user opens 3D Anatomy.
   - Cap pixel ratio at `Math.min(window.devicePixelRatio, 2)`.
   - Properly free old 3D models and textures from memory whenever switching models.

4. **Zero-Credit Free Data Only**
   - Use ONLY CC0, The Unlicense, or Public Domain sources and APIs (such as OpenAlex, PubMed, Reactome, WikiPathways, Gray's Anatomy 1918, and JSON text only from `yuhonas/free-exercise-db` without its photos).
   - Never use "no license" repos or copyrighted textbooks, and always reshape logic cleanly into our own code.

5. **Safety Boundaries**
   - Never break or overwrite existing sign-in/auth or database setup files without asking first.
   - Never store large media files or textbooks in Supabase storage.

6. **Mandatory Visual Proof**
   - After any feature change, run `npm run lint` and `npm run build`.
   - Start the app locally, open it with `/browser` on BOTH a 390px phone view and a 1280px desktop view.
   - Check for hidden errors, fix any bugs you find, and share screenshots before stopping.
