// Set to false and push to bring the whole site back.
// While true, the live site shows only the "currently building this" screen.
// `pnpm dev` always shows the real site, so you can keep working on it.
export const UNDER_MAINTENANCE = true;

// These stay up even during maintenance. Google checks the privacy policy for the Wellbeing Log app.
export const ALWAYS_LIVE = ["/wellbeing-log/privacy"];
