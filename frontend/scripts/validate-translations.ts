/**
 * Translation Completeness Validator
 *
 * Diffs key trees across ru.json, kz.json, en.json and reports:
 * - Missing keys in each locale
 * - Extra keys in each locale
 * - Empty string values
 *
 * Usage: npx tsx scripts/validate-translations.ts
 */

import * as fs from 'fs';
import * as path from 'path';

const MESSAGES_DIR = path.resolve(__dirname, '../src/i18n/messages');
const LOCALES = ['ru', 'kz', 'en'] as const;
const REFERENCE_LOCALE = 'ru'; // Russian is the source of truth

interface FlatKeys {
    [key: string]: string;
}

/** Recursively flatten a nested JSON object into dot-separated keys */
function flattenKeys(obj: Record<string, unknown>, prefix = ''): FlatKeys {
    const result: FlatKeys = {};
    for (const [key, value] of Object.entries(obj)) {
        const fullKey = prefix ? `${prefix}.${key}` : key;
        if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
            Object.assign(result, flattenKeys(value as Record<string, unknown>, fullKey));
        } else {
            result[fullKey] = String(value ?? '');
        }
    }
    return result;
}

function loadMessages(locale: string): FlatKeys {
    const filePath = path.join(MESSAGES_DIR, `${locale}.json`);
    const content = fs.readFileSync(filePath, 'utf-8');
    return flattenKeys(JSON.parse(content));
}

// ─── Main ─────────────────────────────────────────────────────

let hasErrors = false;

const messages: Record<string, FlatKeys> = {};
for (const locale of LOCALES) {
    messages[locale] = loadMessages(locale);
}

const referenceKeys = new Set(Object.keys(messages[REFERENCE_LOCALE]));

console.log(`\n📋 Translation Completeness Report`);
console.log(`${'─'.repeat(50)}`);
console.log(`Reference locale: ${REFERENCE_LOCALE} (${referenceKeys.size} keys)\n`);

for (const locale of LOCALES) {
    if (locale === REFERENCE_LOCALE) continue;

    const localeKeys = new Set(Object.keys(messages[locale]));

    // Missing keys (in reference but not in locale)
    const missing = [...referenceKeys].filter(k => !localeKeys.has(k));
    // Extra keys (in locale but not in reference)
    const extra = [...localeKeys].filter(k => !referenceKeys.has(k));
    // Empty values
    const empty = Object.entries(messages[locale])
        .filter(([, v]) => v.trim() === '')
        .map(([k]) => k);

    console.log(`🌐 ${locale.toUpperCase()} (${localeKeys.size} keys)`);

    if (missing.length === 0 && extra.length === 0 && empty.length === 0) {
        console.log(`   ✅ All keys match reference\n`);
    } else {
        if (missing.length > 0) {
            hasErrors = true;
            console.log(`   ❌ Missing ${missing.length} key(s):`);
            for (const k of missing) {
                console.log(`      - ${k}`);
            }
        }
        if (extra.length > 0) {
            console.log(`   ⚠️  Extra ${extra.length} key(s):`);
            for (const k of extra) {
                console.log(`      + ${k}`);
            }
        }
        if (empty.length > 0) {
            hasErrors = true;
            console.log(`   🔲 Empty ${empty.length} value(s):`);
            for (const k of empty) {
                console.log(`      ○ ${k}`);
            }
        }
        console.log();
    }
}

// Also check reference for empty values
const refEmpty = Object.entries(messages[REFERENCE_LOCALE])
    .filter(([, v]) => v.trim() === '')
    .map(([k]) => k);

if (refEmpty.length > 0) {
    hasErrors = true;
    console.log(`🌐 ${REFERENCE_LOCALE.toUpperCase()} (reference)`);
    console.log(`   🔲 Empty ${refEmpty.length} value(s):`);
    for (const k of refEmpty) {
        console.log(`      ○ ${k}`);
    }
    console.log();
}

console.log(`${'─'.repeat(50)}`);
if (hasErrors) {
    console.log(`❌ Translation issues found. Fix them before shipping.\n`);
    process.exit(1);
} else {
    console.log(`✅ All translations complete and consistent!\n`);
    process.exit(0);
}
