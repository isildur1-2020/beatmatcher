// VERBATIM copy of the statistics code from the original js/main.js (commit 62c4fd8).
// Used ONLY by parity tests to prove the TypeScript engine computes the same results.
/* eslint-disable */
    export function calculateBeatTimes(bpm, offset, maxTime) {
        const beatTimes = [], beatInterval = 60 / bpm;
        let t = offset;
        while (t <= maxTime) {
            beatTimes.push(t);
            t += beatInterval;
        }
        return beatTimes;
    }
    export function findNearestValue(arr, value) {
        if (!arr || arr.length === 0) {
            return;
        }
        return arr.reduce((prev, curr) => {
            return (Math.abs(curr - value) < Math.abs(prev - value) ? curr : prev);
        });
    }


    export function buildBeatPairs(leftBeatTimes, rightBeatTimes) {
        const fewerBeats = leftBeatTimes.length < rightBeatTimes.length ? leftBeatTimes : rightBeatTimes,
            moreBeats = leftBeatTimes.length < rightBeatTimes.length ? rightBeatTimes : leftBeatTimes,
            pairs = moreBeats.map(t => [t, findNearestValue(fewerBeats, t)]).sort(v => Math.min(...v));

        function contiguous(firstPair, secondPair) {
            if (!firstPair || !secondPair) {
                return false;
            }
            return Math.max(...firstPair) === Math.min(...secondPair);
        }

        if (contiguous(pairs[0], pairs[1])) {
            pairs.shift();
        }
        if (contiguous(pairs[pairs.length-2], pairs[pairs.length-1])) {
            pairs.pop();
        }
        return pairs;
    }
    export function legacyUpdateStats(model, leftPlayer, rightPlayer) {
        const maxTime = 10,
            leftBaseBpm = model.leftLoop.bpm,
            rightBaseBpm = model.rightLoop.bpm,
            leftBpm = leftBaseBpm * leftPlayer.pitch,
            rightBpm = rightBaseBpm * rightPlayer.pitch,
            leftOffset = leftPlayer.offset,
            rightOffset = rightPlayer.offset,
            medianBpm = (leftBpm + rightBpm) / 2,
            bpmDiff = Math.abs(leftBpm - rightBpm),
            bpmDiffPercent = 100 * bpmDiff / medianBpm,
            leftBeatOffset = (leftOffset * leftBaseBpm / leftBpm) % (60 / leftBpm),
            leftBeatTimes = calculateBeatTimes(leftBpm, leftBeatOffset, maxTime),
            rightBeatOffset = (rightOffset * rightBaseBpm / rightBpm) % (60 / rightBpm),
            rightBeatTimes = calculateBeatTimes(rightBpm, rightBeatOffset, maxTime),
            beatPairs = buildBeatPairs(leftBeatTimes, rightBeatTimes),
            totalMismatch = beatPairs.reduce((total, pair) => total + Math.abs(pair[0] - pair[1]), 0),
            totalMismatchPercent = 100 * totalMismatch / maxTime;

        return {bpmDiff, bpmDiffPercent, leftBeatTimes, rightBeatTimes, beatPairs, totalMismatchPercent, maxTime};
}
