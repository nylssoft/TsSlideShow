type AuthResult = {
    token?: string;
    requiresPin?: boolean;
    requiresPass2?: boolean;
    longLivedToken?: string;
};

function sessionToken(): string | undefined {
    if (sessionStorage.getItem("pin-required") === "true") return undefined;
    const stored = sessionStorage.getItem("pwdman-state");
    if (!stored) return undefined;
    const state = JSON.parse(stored) as AuthResult | null;
    return state && !state.requiresPin && !state.requiresPass2 && typeof state.token === "string" && state.token
        ? state.token : undefined;
}

export async function getAuthenticationToken(): Promise<string | undefined> {
    const existing = sessionToken();
    if (existing) return existing;
    if (sessionStorage.getItem("pin-required") === "true") return undefined;
    const pending = sessionStorage.getItem("pwdman-state");
    if (pending) {
        const state = JSON.parse(pending) as AuthResult | null;
        if (state?.requiresPin || state?.requiresPass2) return undefined;
    }
    const longLivedToken = localStorage.getItem("pwdman-lltoken");
    if (!longLivedToken) return undefined;
    const clientInfo = localStorage.getItem("clientinfo");
    const uuid: unknown = clientInfo ? (JSON.parse(clientInfo) as { uuid?: unknown }).uuid : "";
    if (typeof uuid !== "string") throw new Error("Invalid client UUID");
    const response = await fetch("/api/pwdman/auth/lltoken", { headers: { token: longLivedToken, uuid } });
    if (!response.ok) throw new Error(`Long-lived token authentication: HTTP ${response.status}`);
    const result = await response.json() as AuthResult | null;
    if (!result || typeof result !== "object") throw new Error("Invalid authentication response");
    if (result.requiresPin || result.requiresPass2) return undefined;
    if (typeof result.token !== "string" || !result.token || typeof result.longLivedToken !== "string" || !result.longLivedToken) {
        throw new Error("Invalid authentication tokens");
    }
    sessionStorage.setItem("pwdman-state", JSON.stringify({ token: result.token, requiresPass2: false }));
    localStorage.setItem("pwdman-lltoken", result.longLivedToken);
    return result.token;
}
