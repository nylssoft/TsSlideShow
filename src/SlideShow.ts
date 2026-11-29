import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import "./SlideShow.css";
import { getAuthenticationToken } from "./Security";
import { pictureUrl } from "./PictureFormat";
import { groupPicturesByMonth } from "./PictureTimeline";
import { readSlideshowState, savePictureFit, saveShuffle } from "./SlideShowStorage";
import { version } from "../package.json";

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
        showFullPicture: "Show full picture", fillScreen: "Return to cropped view",
        showTimeline: "Show timeline", hideTimeline: "Hide timeline", timeline: "Picture timeline",
        timelineUnavailable: "Timeline requires random order to be disabled", undated: "Undated",
    },
    de: {
        title: "Bildergalerie", previous: "Vorheriges Bild", next: "Nächstes Bild",
        pause: "Bildergalerie anhalten", play: "Bildergalerie abspielen",
        shuffleOn: "Zufallswiedergabe ein", shuffleOff: "Zufallswiedergabe aus",
        empty: "Keine Bilder verfügbar.", error: "Die Bildergalerie konnte nicht geladen werden.",
        authError: "Die Anmeldung konnte nicht geprüft werden; öffentliche Bilder werden angezeigt.",
        pictureInfo: "Bildinformationen",
        showFullPicture: "Ganzes Bild anzeigen", fillScreen: "Zurück zur beschnittenen Ansicht",
        showTimeline: "Zeitleiste anzeigen", hideTimeline: "Zeitleiste ausblenden", timeline: "Bilder nach Datum",
        timelineUnavailable: "Zeitleiste nur ohne Zufallswiedergabe verfügbar", undated: "Ohne Datum",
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
    private readonly savedState = readSlideshowState();
    private pictures: Picture[] = [];
    private index = 0;
    private interval = 0;
    private timer?: number;
    private playing = true;
    private showFullPicture = this.savedState.showFullPicture;
    private readonly shuffleParameter = new URLSearchParams(location.search).get("shuffle");
    private shuffle = this.shuffleParameter === null ? this.savedState.shuffle : this.shuffleParameter === "true";
    private timelineVisible = false;
    private timelineButtons: { button: HTMLButtonElement; indices: readonly number[] }[] = [];
    private touch?: { x: number; id: number };
    private versionClickCount = 0;
    private lastVersionClick = 0;
    private versionHideTimer?: number;
    private readonly picture = element("div", "picture");
    private readonly info = element("div", "slideshow-info text-white");
    private readonly footer = element("footer", "footer");
    private readonly controls = element("div", "controls");
    private readonly pictureCount = element("span", "picture-count text-white small");
    private readonly controlButtons = element("div", "control-buttons");
    private readonly timeline = element("nav", "timeline");
    private readonly versionLabel = element("div", "version", `v${version}`);
    private readonly versionTrigger = element("div", "version-trigger");
    private readonly status = element("p", "status");
    private readonly playButton = this.button("", "bi-pause-fill", () => this.togglePlayback());
    private readonly shuffleButton = this.button("", "bi-shuffle", () => this.toggleShuffle());
    private readonly fitButton = this.button("", "bi-arrows-angle-contract", () => this.togglePictureFit());
    private readonly timelineButton = this.button("", "bi-clock-history", () => this.toggleTimeline());

    public async start(): Promise<void> {
        if (this.shuffleParameter !== null) saveShuffle(this.shuffle);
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
        document.body.classList.toggle("contain-mode", this.showFullPicture);
        this.controlButtons.append(
            this.button(text.previous, "bi-chevron-left", () => this.move(-1)),
            this.button(text.next, "bi-chevron-right", () => this.move(1)),
            this.shuffleButton, this.playButton, this.fitButton, this.timelineButton,
        );
        this.controls.append(this.pictureCount, this.controlButtons);
        this.footer.append(this.controls, this.info);
        this.versionTrigger.setAttribute("aria-hidden", "true");
        this.timeline.id = "picture-timeline";
        this.timeline.setAttribute("aria-label", text.timeline);
        this.timeline.hidden = true;
        this.timelineButton.setAttribute("aria-controls", this.timeline.id);
        document.body.append(this.picture, this.footer, this.timeline, this.status, this.versionLabel, this.versionTrigger);
        this.renderTimeline();
        document.addEventListener("keydown", event => {
            if (event.key === "ArrowLeft") this.move(-1);
            if (event.key === "ArrowRight") this.move(1);
        });
        document.addEventListener("touchstart", event => {
            if (event.target instanceof Node && this.timeline.contains(event.target)) {
                this.touch = undefined;
                return;
            }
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
            if (event.target !== this.versionTrigger) this.versionClickCount = 0;
            if (event.target === this.picture || event.target === document.body || event.target === document.documentElement) {
                document.body.classList.toggle("controls-hidden");
            }
        });
        this.versionTrigger.addEventListener("click", () => this.handleVersionClick());
        window.addEventListener("resize", () => this.updatePicture());
        this.updateControls();
        this.updatePicture();
        this.schedule();
    }

    private handleVersionClick(): void {
        const now = Date.now();
        this.versionClickCount = now - this.lastVersionClick <= 1000 ? this.versionClickCount + 1 : 1;
        this.lastVersionClick = now;
        if (this.versionClickCount !== 3) return;
        this.versionClickCount = 0;
        this.versionLabel.style.visibility = "visible";
        if (this.versionHideTimer !== undefined) window.clearTimeout(this.versionHideTimer);
        this.versionHideTimer = window.setTimeout(() => {
            this.versionLabel.style.visibility = "hidden";
            this.versionHideTimer = undefined;
        }, 5000);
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
        this.pictureCount.textContent = `${picture ? this.index + 1 : 0} / ${this.pictures.length}`;
        this.updateTimelineSelection();
        if (!picture) {
            this.info.textContent = text.empty;
            this.fitInfo();
            return;
        }
        const url = pictureUrl(picture.url, picture.url43, window.innerWidth, window.innerHeight);
        this.picture.style.backgroundImage = `url(${JSON.stringify(url)})`;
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
        this.labelButton(this.fitButton, this.showFullPicture ? text.fillScreen : text.showFullPicture);
        const fitIcon = this.fitButton.querySelector("i");
        if (fitIcon) fitIcon.className = `bi ${this.showFullPicture ? "bi-arrows-angle-expand" : "bi-arrows-angle-contract"}`;
        this.fitButton.setAttribute("aria-pressed", String(this.showFullPicture));
        this.labelButton(this.timelineButton, this.shuffle ? text.timelineUnavailable :
            this.timelineVisible ? text.hideTimeline : text.showTimeline);
        this.timelineButton.disabled = this.shuffle || this.pictures.length === 0;
        this.timelineButton.setAttribute("aria-expanded", String(this.timelineVisible));
        this.timelineButton.setAttribute("aria-pressed", String(this.timelineVisible));
    }

    private renderTimeline(): void {
        this.timeline.replaceChildren();
        this.timelineButtons = [];
        if (this.shuffle) return;
        const monthFormatter = new Intl.DateTimeFormat(language, { month: "long" });
        let previousYear: number | null | undefined;
        for (const group of groupPicturesByMonth(this.pictures)) {
            if (group.year !== previousYear) {
                this.timeline.append(element("h2", "timeline-year", group.year === null ? text.undated : String(group.year)));
                previousYear = group.year;
            }
            const label = group.month === null ? text.undated :
                monthFormatter.format(new Date(2000, group.month, 1));
            const button = element("button", "timeline-month");
            button.type = "button";
            button.setAttribute("aria-label", `${label}${group.year === null ? "" : ` ${group.year}`} (${group.indices.length})`);
            button.append(element("span", "", label), element("span", "timeline-count", String(group.indices.length)));
            button.addEventListener("click", () => {
                this.index = group.indices[0];
                this.updatePicture();
                this.schedule();
            });
            this.timeline.append(button);
            this.timelineButtons.push({ button, indices: group.indices });
        }
    }

    private updateTimelineSelection(): void {
        for (const { button, indices } of this.timelineButtons) {
            const selected = indices.includes(this.index);
            const wasSelected = button.hasAttribute("aria-current");
            if (selected) button.setAttribute("aria-current", "date");
            else button.removeAttribute("aria-current");
            if (selected && !wasSelected && this.timelineVisible) {
                button.scrollIntoView({ block: "nearest" });
            }
        }
    }

    private toggleTimeline(): void {
        if (this.timelineButton.disabled) return;
        this.timelineVisible = !this.timelineVisible;
        this.timeline.hidden = !this.timelineVisible;
        document.body.classList.toggle("timeline-open", this.timelineVisible);
        this.updateControls();
        this.updatePicture();
        if (this.timelineVisible) this.timeline.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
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

    private togglePictureFit(): void {
        this.showFullPicture = !this.showFullPicture;
        savePictureFit(this.showFullPicture);
        document.body.classList.toggle("contain-mode", this.showFullPicture);
        this.updateControls();
        this.updatePicture();
    }

    private toggleShuffle(): void {
        this.shuffle = !this.shuffle;
        this.timelineVisible = false;
        this.timeline.hidden = true;
        document.body.classList.remove("timeline-open");
        saveShuffle(this.shuffle);
        const url = new URL(location.href);
        url.searchParams.set("shuffle", String(this.shuffle));
        history.replaceState(null, "", url);
        this.orderPictures();
        this.index = 0;
        this.renderTimeline();
        this.updateControls();
        this.updatePicture();
        this.schedule();
    }
}

void new SlideShow().start();
