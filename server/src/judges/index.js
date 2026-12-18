import codeforces from './codeforces.js';
import atcoder from './atcoder.js';
import leetcode from './leetcode.js';
import codechef from './codechef.js';
import hackerrank from './hackerrank.js';
import cses from './cses.js';
import kattis from './kattis.js';
import vjudge from './vjudge.js';
import umsa from './umsa.js';

// El orden es el del menú del frontend.
export const judges = [codeforces, atcoder, leetcode, codechef, cses, hackerrank, vjudge, umsa, kattis];

export const judgeById = Object.fromEntries(judges.map((j) => [j.id, j]));
