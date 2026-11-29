export type TimelineGroup = {
    year: number | null;
    month: number | null;
    indices: number[];
};

export function groupPicturesByMonth(pictures: readonly { date?: string | null }[]): TimelineGroup[] {
    const groups = new Map<string, TimelineGroup>();
    pictures.forEach((picture, index) => {
        const date = picture.date ? new Date(picture.date) : null;
        const valid = date !== null && !Number.isNaN(date.getTime());
        const year = valid ? date.getFullYear() : null;
        const month = valid ? date.getMonth() : null;
        const key = `${year}-${month}`;
        const group = groups.get(key);
        if (group) group.indices.push(index);
        else groups.set(key, { year, month, indices: [index] });
    });
    return [...groups.values()].sort((a, b) => {
        if (a.year === null) return b.year === null ? 0 : 1;
        if (b.year === null) return -1;
        return b.year - a.year || (b.month ?? 0) - (a.month ?? 0);
    });
}
