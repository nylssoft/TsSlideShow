function readLanguage(scope: "sessionStorage" | "localStorage", key: string): string | null {
    try {
        return window[scope].getItem(key);
    } catch (error) {
        console.error(`Could not read ${scope} language:`, error);
        return null;
    }
}

export function getLanguage(): "en" | "de" {
    const locale = readLanguage("sessionStorage", "portal-display-locale") ||
        readLanguage("localStorage", "locale") || navigator.language;
    return locale.toLowerCase().startsWith("de") ? "de" : "en";
}
