export function pictureUrl(url: string, url43: string | null | undefined, width: number, height: number): string {
    // The geometric midpoint minimizes the proportion cropped or letterboxed.
    const midpoint = Math.sqrt((4 / 3) * (16 / 9));
    return url43 && width / height < midpoint ? url43 : url;
}
