const viewKey = "tsslideshow-view";
const pictureKey = "tsslideshow-picture";
const shuffleKey = "tsslideshow-shuffle";

function read(key: string): string | null {
    try {
        return localStorage.getItem(key);
    } catch (error) {
        console.error(`Could not read ${key}:`, error);
        return null;
    }
}

function write(key: string, value: string): void {
    try {
        localStorage.setItem(key, value);
    } catch (error) {
        console.error(`Could not save ${key}:`, error);
    }
}

export function readSlideshowState(): { showFullPicture: boolean; lastPicture: string | null; shuffle: boolean } {
    const shuffle = read(shuffleKey);
    if (shuffle !== null && shuffle !== "true" && shuffle !== "false") {
        console.error(`Invalid saved ${shuffleKey}:`, shuffle);
    }
    return {
        showFullPicture: read(viewKey) === "contain",
        lastPicture: read(pictureKey),
        shuffle: shuffle === "true",
    };
}

export function savePictureFit(showFullPicture: boolean): void {
    write(viewKey, showFullPicture ? "contain" : "cropped");
}

export function saveLastPicture(url: string): void {
    write(pictureKey, url);
}

export function saveShuffle(shuffle: boolean): void {
    write(shuffleKey, String(shuffle));
}
