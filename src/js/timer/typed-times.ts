/** A time that was typed, as the time signal wants it: the comment, the scramble and the times */
export type TypedTime = { solve: [string, string | undefined, number[]]; date?: string };

//                 |1st     |2nd    |3rd    |4th        |5th        |6th              |7th                    |8th              |9th
const FORMAT =
    /^\s*(?:[\d]+\. )?\(?(DNF)?\(?(\d*?):?(\d*?):?(\d*\.?\d*?)(\+)?\)?(?:=([\d:.+]+?))?(?:\[([^\]]+)\])?\)?\s*(?:   ([^@].*?))?(?:   @(.*?))?\s*$/;
const TIME = /^(\d*?):?(\d*?):?(\d*\.?\d*?)$/;

const toMilliseconds = (hours: string, minutes: string, seconds: string) =>
    Math.round(3600000 * Math.floor(+hours) + 60000 * Math.floor(+minutes) + 1000 * parseFloat(seconds));

/** Only digits: the unit says what they are, like 20100 for X:XX:XX.XX */
function fromDigits(digits: number, unit: number) {
    const time = Math.floor(digits / (unit % 10000));
    const hours = Math.floor(time / 10000000);
    const minutes = Math.floor(time / 100000) % 100;
    if (unit > 20000) {
        return (60 * hours + minutes) * 60000 + (time % 100000);
    } else if (unit > 10000) {
        return (100 * hours + minutes) * 60000 + (time % 100000);
    }
    return time;
}

/** When each phase but the last ended, from the last one. None if they don't add up to the time. */
function parsePhases(text: string, time: number) {
    const ends: number[] = [];
    let left = time;
    for (const phase of text.split("+").reverse()) {
        const match = TIME.exec(phase);
        if (!match) {
            return [];
        }
        left -= toMilliseconds(match[1], match[2], match[3]);
        ends.push(Math.max(0, left));
    }
    return Math.abs(left) > 10 * ends.length ? [] : ends.slice(0, -1);
}

export function parseTimes(text: string, unit: number): TypedTime[] {
    const result: TypedTime[] = [];
    for (const part of text.split(/\s*[,\n]\s*/)) {
        const match = FORMAT.exec(part);
        if (!match || match[4] == "") {
            continue;
        }
        const [, dnf, hours, minutes, seconds, plus, phases, comment, scramble, date] = match;
        let time = ~~toMilliseconds(hours, minutes, seconds);
        if (time <= 0) {
            continue;
        }
        if (hours == "" && minutes == "" && /^\d+$/.test(seconds)) {
            time = fromDigits(time, unit);
        }
        let penalty = 0;
        if (dnf) {
            penalty = -1;
        } else if (plus && time > 2000) {
            penalty = 2000;
            time -= 2000;
        }
        result.push({
            solve: [comment || "", scramble, [penalty, time, ...(phases ? parsePhases(phases, time) : [])]],
            date,
        });
    }
    return result;
}
