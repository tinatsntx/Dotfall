const atlas = typeof Image === 'undefined' ? null : new Image();
if (atlas)
    atlas.src = './dotfall-plush-atlas.png';
export function resultText(result, link) {
    return [`DOTFALL · ${result.title}`, `${result.stars ? '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars) + ' ' : ''}${result.score} points · ${result.detail}`, result.marks, link].filter(Boolean).join('\n');
}
export function drawCard(result) {
    const card = document.createElement('canvas');
    card.width = 800;
    card.height = 420;
    const pen = card.getContext('2d');
    if (!pen)
        return card;
    const wash = pen.createLinearGradient(0, 0, 800, 420);
    wash.addColorStop(0, '#e8e0ef');
    wash.addColorStop(1, '#f4e7d7');
    pen.fillStyle = wash;
    pen.fillRect(0, 0, 800, 420);
    pen.fillStyle = '#403951';
    pen.font = '800 64px ui-rounded,system-ui,sans-serif';
    pen.fillText('dotfall', 48, 96);
    pen.fillStyle = '#e8a179';
    pen.fillText('.', 48 + pen.measureText('dotfall').width, 96);
    pen.fillStyle = '#796493';
    pen.font = '600 30px ui-rounded,system-ui,sans-serif';
    pen.fillText(result.title, 50, 150);
    pen.fillStyle = '#a48451';
    pen.font = '700 62px ui-rounded,system-ui,sans-serif';
    pen.fillText(result.stars ? '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars) : '∞', 48, 236);
    pen.fillStyle = '#403951';
    pen.font = '800 54px ui-rounded,system-ui,sans-serif';
    pen.fillText(`${result.score} points`, 48, 312);
    pen.fillStyle = '#82798c';
    pen.font = '500 26px ui-rounded,system-ui,sans-serif';
    pen.fillText(result.detail, 50, 356);
    pen.fillStyle = '#796493';
    pen.font = '500 26px ui-rounded,system-ui,sans-serif';
    pen.fillText(result.marks.slice(0, 28), 50, 394);
    if (atlas?.complete && atlas.naturalWidth) {
        const half = atlas.naturalWidth / 2;
        for (let i = 0; i < 4; i++)
            pen.drawImage(atlas, (i % 2) * half, Math.floor(i / 2) * half, half, half, 470 + (i % 2) * 150, 70 + Math.floor(i / 2) * 150, 150, 150);
    }
    return card;
}
export async function shareResult(result, link) {
    const text = resultText(result, link), card = drawCard(result);
    try {
        const blob = await new Promise(done => card.toBlob(done, 'image/png'));
        const file = blob && typeof File !== 'undefined' ? new File([blob], 'dotfall.png', { type: 'image/png' }) : null;
        if (file && navigator.canShare?.({ files: [file] })) {
            await navigator.share({ files: [file], text });
            return 'shared';
        }
        if (navigator.share) {
            await navigator.share({ text });
            return 'shared';
        }
    }
    catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError')
            return 'shown';
    }
    try {
        await navigator.clipboard.writeText(text);
        return 'copied';
    }
    catch {
        return 'shown';
    }
}
