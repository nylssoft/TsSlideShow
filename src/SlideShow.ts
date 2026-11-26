import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import "./SlideShow.css";
import { getAuthenticationToken } from "./Security";

type Picture = {
    url: string;
    url43?: string | null;
    summary?: string | null;
    city?: string | null;
    country?: string | null;
    date?: string | null;
};

const translations = {
    en: {
        title: "Slide show", previous: "Previous picture", next: "Next picture",
        pause: "Pause slide show", play: "Play slide show", shuffleOn: "Enable random slide show",
        shuffleOff: "Disable random slide show",
        empty: "No pictures available.", error: "Could not load the slideshow.",
        authError: "Authentication could not be checked; showing public pictures.",
        pictureInfo: "Picture information",
    },
    de: {
        title: "Bildergalerie", previous: "Vorheriges Bild", next: "Nächstes Bild",
        pause: "Bildergalerie anhalten", play: "Bildergalerie abspielen",
        shuffleOn: "Zufallswiedergabe ein", shuffleOff: "Zufallswiedergabe aus",
        empty: "Keine Bilder verfügbar.", error: "Die Bildergalerie konnte nicht geladen werden.",
        authError: "Die Anmeldung konnte nicht geprüft werden; öffentliche Bilder werden angezeigt.",
        pictureInfo: "Bildinformationen",
    },
};

function getLanguage(): "en" | "de" {
    try {
        const locale = localStorage.getItem("locale") || navigator.language;
        return locale.toLowerCase().startsWith("de") ? "de" : "en";
    } catch (error) {
        console.error("Could not read the saved language:", error);
        return navigator.language.toLowerCase().startsWith("de") ? "de" : "en";
    }
}

const language = getLanguage();
const text = translations[language];
document.documentElement.lang = language;
document.title = text.title;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, label?: string): HTMLElementTagNameMap[K] {
    const result = document.createElement(tag);
    if (className) result.className = className;
    if (label) result.textContent = label;
    return result;
}

function parsePictures(value: unknown): { pictures: Picture[]; interval: number } {
    if (typeof value !== "object" || value === null || !("pictures" in value) || !Array.isArray(value.pictures) ||
        !("interval" in value) || typeof value.interval !== "number" || !Number.isFinite(value.interval)) {
        throw new Error("Invalid slideshow response");
    }
    const pictures: Picture[] = value.pictures.map((item: unknown) => {
        if (typeof item !== "object" || item === null || !("url" in item) || typeof item.url !== "string" || !item.url) {
            throw new Error("Invalid slideshow picture");
        }
        const record = item as Record<string, unknown>;
        for (const field of ["url43", "summary", "city", "country", "date"]) {
            if (record[field] != null && typeof record[field] !== "string") throw new Error(`Invalid picture ${field}`);
        }
        return item as Picture;
    });
    return { pictures, interval: value.interval };
}

async function getJson(url: string, token?: string): Promise<unknown> {
    const response = await fetch(url, token ? { headers: { token } } : undefined);
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    return response.json() as Promise<unknown>;
}

function formatDate(value: string | null | undefined): string {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(language, { year: "numeric", month: "short", day: "numeric" });
}

class SlideShow {
    private pictures: Picture[] = [];
    private index = 0;
    private interval = 0;
    private timer?: number;
    private playing = true;
    private shuffle = !new URLSearchParams(location.search).has("shuffle") ||
        new URLSearchParams(location.search).get("shuffle") === "true";
    private touch?: { x: number; id: number };
    private readonly header = element("h1", "header h4 text-white");
    private readonly info = element("div", "slideshow-info text-white");
    private readonly footer = element("footer", "footer");
    private readonly datePreview = element("div", "footerdate small text-white");
    private readonly controls = element("div", "controls");
    private readonly status = element("p", "status");
    private readonly playButton = this.button("", "bi-pause-fill", () => this.togglePlayback());
    private readonly shuffleButton = this.button("", "bi-shuffle", () => this.toggleShuffle());

    public async start(): Promise<void> {
        let token: string | undefined;
        try {
            token = await getAuthenticationToken();
        } catch (error) {
            console.error("Authentication failed:", error);
            this.showStatus(text.authError);
        }
        try {
            const model = parsePictures(await getJson("/api/pwdman/slideshow", token));
            this.pictures = model.pictures;
            this.interval = model.interval;
            this.orderPictures();
        } catch (error) {
            console.error("Could not load slideshow:", error);
            this.showStatus(text.error);
        }
        this.render();
    }

    private button(label: string, iconName: string, action: () => void): HTMLButtonElement {
        const button = element("button", "control btn btn-dark btn-sm");
        button.type = "button";
        const icon = element("i", `bi ${iconName}`);
        icon.setAttribute("aria-hidden", "true");
        button.append(icon);
        this.labelButton(button, label);
        button.addEventListener("click", action);
        return button;
    }

    private labelButton(button: HTMLButtonElement, label: string): void {
        button.title = label;
        button.setAttribute("aria-label", label);
    }

    private showStatus(message: string): void {
        this.status.textContent = this.status.textContent ? `${this.status.textContent} ${message}` : message;
        this.status.classList.add("alert", "alert-warning");
        this.status.setAttribute("role", "alert");
    }

    private render(): void {
        document.body.replaceChildren();
        document.body.append(this.header);
        this.controls.append(
            this.button(text.previous, "bi-chevron-left", () => this.move(-1)),
            this.button(text.next, "bi-chevron-right", () => this.move(1)),
            this.shuffleButton, this.playButton,
        );
        this.footer.append(this.controls, this.info, this.datePreview);
        document.body.append(this.footer, this.status);
        this.controls.addEventListener("click", event => event.stopPropagation());
        this.footer.addEventListener("click", event => this.seek(event.clientX));
        this.footer.addEventListener("mousemove", event => this.preview(event.clientX));
        this.footer.addEventListener("mouseleave", () => { this.datePreview.textContent = ""; });
        document.addEventListener("keydown", event => {
            if (event.key === "ArrowLeft") this.move(-1);
            if (event.key === "ArrowRight") this.move(1);
        });
        document.addEventListener("touchstart", event => {
            if (event.changedTouches.length === 1) {
                const touch = event.changedTouches[0];
                this.touch = { x: touch.clientX, id: touch.identifier };
            } else this.touch = undefined;
        }, { passive: true });
        document.addEventListener("touchend", event => {
            if (this.touch && event.changedTouches.length === 1 && event.changedTouches[0].identifier === this.touch.id) {
                const distance = event.changedTouches[0].clientX - this.touch.x;
                if (distance > 100) this.move(-1);
                if (distance < -100) this.move(1);
            }
            this.touch = undefined;
        }, { passive: true });
        document.addEventListener("touchcancel", () => { this.touch = undefined; }, { passive: true });
        document.addEventListener("click", event => {
            if (event.target === document.body || event.target === document.documentElement) {
                document.body.classList.toggle("controls-hidden");
            }
        });
        window.addEventListener("resize", () => this.updatePicture());
        this.updateControls();
        this.updatePicture();
        this.schedule();
    }

    private orderPictures(): void {
        if (this.shuffle) {
            for (let i = this.pictures.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [this.pictures[i], this.pictures[j]] = [this.pictures[j], this.pictures[i]];
            }
        } else {
            this.pictures.sort((a, b) => {
                if (a.date && b.date) return new Date(b.date).getTime() - new Date(a.date).getTime();
                if (a.date) return -1;
                if (b.date) return 1;
                return (a.summary || "").localeCompare(b.summary || "", language);
            });
        }
    }

    private updatePicture(): void {
        const picture = this.pictures[this.index];
        this.header.textContent = `${text.title} ${picture ? this.index + 1 : 0}/${this.pictures.length}`;
        if (!picture) {
            this.info.textContent = text.empty;
            this.fitInfo();
            return;
        }
        const url = window.innerWidth / window.innerHeight < 1.7 && picture.url43 ? picture.url43 : picture.url;
        document.body.style.backgroundImage = `url(${JSON.stringify(url)})`;
        const caption = [picture.summary, picture.city, picture.country, formatDate(picture.date)].filter(Boolean).join(" // ");
        if (this.info.textContent !== caption) {
            this.info.textContent = caption;
            this.info.scrollTop = 0;
        }
        this.fitInfo();
    }

    private fitInfo(): void {
        this.info.style.fontSize = "";
        let size = parseFloat(window.getComputedStyle(this.info).fontSize);
        while (this.info.scrollHeight > this.info.clientHeight && size > 12) {
            size = Math.max(12, size - 1);
            this.info.style.fontSize = `${size}px`;
        }
        if (this.info.scrollHeight > this.info.clientHeight) {
            this.info.tabIndex = 0;
            this.info.setAttribute("role", "region");
            this.info.setAttribute("aria-label", text.pictureInfo);
        } else {
            this.info.removeAttribute("tabindex");
            this.info.removeAttribute("role");
            this.info.removeAttribute("aria-label");
        }
    }

    private updateControls(): void {
        this.labelButton(this.playButton, this.playing ? text.pause : text.play);
        const icon = this.playButton.querySelector("i");
        if (icon) icon.className = `bi ${this.playing ? "bi-pause-fill" : "bi-play-fill"}`;
        this.playButton.setAttribute("aria-pressed", String(!this.playing));
        this.labelButton(this.shuffleButton, this.shuffle ? text.shuffleOff : text.shuffleOn);
        this.shuffleButton.classList.toggle("greyed-out", !this.shuffle);
        this.shuffleButton.setAttribute("aria-pressed", String(this.shuffle));
    }

    private schedule(): void {
        if (this.timer !== undefined) window.clearTimeout(this.timer);
        this.timer = undefined;
        if (this.playing && this.pictures.length > 1 && this.interval > 0) {
            this.timer = window.setTimeout(() => this.move(1), this.interval * 1000);
        }
    }

    private move(offset: number): void {
        if (this.pictures.length < 2) return;
        this.index = (this.index + offset + this.pictures.length) % this.pictures.length;
        this.updatePicture();
        this.schedule();
    }

    private togglePlayback(): void {
        this.playing = !this.playing;
        this.updateControls();
        this.schedule();
    }

    private toggleShuffle(): void {
        this.shuffle = !this.shuffle;
        this.datePreview.textContent = "";
        const url = new URL(location.href);
        url.searchParams.set("shuffle", String(this.shuffle));
        history.replaceState(null, "", url);
        this.orderPictures();
        this.index = 0;
        this.updateControls();
        this.updatePicture();
        this.schedule();
    }

    private timelineIndex(clientX: number): number {
        const rect = this.footer.getBoundingClientRect();
        return Math.max(0, Math.min(this.pictures.length - 1, Math.round(((clientX - rect.left) / rect.width) * this.pictures.length)));
    }

    private seek(clientX: number): void {
        if (this.shuffle || this.pictures.length < 2) return;
        this.index = this.timelineIndex(clientX);
        this.updatePicture();
        this.schedule();
    }

    private preview(clientX: number): void {
        if (this.shuffle || this.pictures.length < 2) return;
        this.datePreview.textContent = formatDate(this.pictures[this.timelineIndex(clientX)].date);
        this.datePreview.style.left = `${Math.max(0, Math.min(window.innerWidth - this.datePreview.offsetWidth, clientX - this.datePreview.offsetWidth / 2))}px`;
    }
}

void new SlideShow().start();
