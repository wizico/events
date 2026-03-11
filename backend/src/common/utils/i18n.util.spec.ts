import { parseLang, localized } from './i18n.util';

describe('parseLang', () => {
    it('returns "ru" when no header provided', () => {
        expect(parseLang(undefined)).toBe('ru');
        expect(parseLang('')).toBe('ru');
    });

    it('parses simple language codes', () => {
        expect(parseLang('ru')).toBe('ru');
        expect(parseLang('en')).toBe('en');
        expect(parseLang('kz')).toBe('kz');
    });

    it('maps ISO 639-1 "kk" to internal "kz"', () => {
        expect(parseLang('kk')).toBe('kz');
        expect(parseLang('kk-KZ')).toBe('kz');
    });

    it('handles weighted Accept-Language headers', () => {
        expect(parseLang('kk-KZ,ru;q=0.9,en;q=0.8')).toBe('kz');
        expect(parseLang('en-US,en;q=0.9,ru;q=0.8')).toBe('en');
        expect(parseLang('ru-RU,ru;q=0.9')).toBe('ru');
    });

    it('defaults unknown languages to "ru"', () => {
        expect(parseLang('fr')).toBe('ru');
        expect(parseLang('de-DE')).toBe('ru');
        expect(parseLang('zh-CN')).toBe('ru');
    });

    it('handles case-insensitive input', () => {
        expect(parseLang('EN')).toBe('en');
        expect(parseLang('KK-KZ')).toBe('kz');
        expect(parseLang('KZ')).toBe('kz');
    });
});

describe('localized', () => {
    it('returns default value when no lang specified', () => {
        expect(localized('Привет', 'Сәлем', 'Hello')).toBe('Привет');
        expect(localized('Привет', 'Сәлем', 'Hello', 'ru')).toBe('Привет');
    });

    it('returns Kazakh translation when lang is "kz"', () => {
        expect(localized('Привет', 'Сәлем', 'Hello', 'kz')).toBe('Сәлем');
    });

    it('returns English translation when lang is "en"', () => {
        expect(localized('Привет', 'Сәлем', 'Hello', 'en')).toBe('Hello');
    });

    it('falls back to default when KZ translation is null', () => {
        expect(localized('Привет', null, 'Hello', 'kz')).toBe('Привет');
    });

    it('falls back to default when EN translation is null', () => {
        expect(localized('Привет', 'Сәлем', null, 'en')).toBe('Привет');
    });

    it('falls back to default when KZ translation is empty string', () => {
        expect(localized('Привет', '', 'Hello', 'kz')).toBe('Привет');
    });

    it('handles null defaultVal correctly', () => {
        expect(localized(null, 'Сәлем', 'Hello', 'kz')).toBe('Сәлем');
        expect(localized(null, null, null, 'kz')).toBeNull();
        expect(localized(null, null, null)).toBeNull();
    });

    it('handles undefined translations', () => {
        expect(localized('Привет', undefined, undefined, 'kz')).toBe('Привет');
        expect(localized('Привет', undefined, undefined, 'en')).toBe('Привет');
    });
});
