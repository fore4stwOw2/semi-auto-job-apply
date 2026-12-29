import { existsSync, readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { dataDir } from './ledger.mjs';

export const defaults = JSON.parse(readFileSync(new URL('../profile.template.json', import.meta.url), 'utf8'));
export const degrees = ['高中', '大专', '本科', '硕士', '博士'];
export const profilePath = directory => join(directory, 'profile.json');
const object = value => value != null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const words = value => Array.isArray(value) && value.every(text);

export function validateProfile(input) {
  if (!object(input)) throw Error('profile.json 需要 JSON 对象');
  const value = { ...defaults, ...input };
  for (const key of ['cities', 'exclude']) {
    if (!words(value[key])) throw Error(key + ' 需要字符串数组');
  }
  for (const key of ['years', 'minMonthlyK']) {
    const n = value[key];
    if (n !== null && (!Number.isFinite(n) || n < 0)) throw Error(key + ' 需要非负数字或 null');
  }
  if (!Number.isInteger(value.threshold) || value.threshold < 0 || value.threshold > 100) throw Error('threshold 需要 0 到 100 的整数');
  if (value.education && !degrees.includes(value.education)) throw Error('education 请填写高中、大专、本科、硕士或博士');
  if (value.freshGraduate !== null && typeof value.freshGraduate !== 'boolean') throw Error('freshGraduate 需要布尔值或 null');
  if (value.graduationYear != null && (!Number.isInteger(value.graduationYear) || value.graduationYear < 1900 || value.graduationYear > 2200)) throw Error('graduationYear 需要四位年份');
  if (!object(value.directions) || Object.entries(value.directions).some(([name, keys]) => !text(name) || !words(keys) || !keys.length)) {
    throw Error('directions 每个方向需要名称和关键词数组');
  }
  if (!object(value.resumes) || !Object.values(value.resumes).every(item => typeof item === 'string')) throw Error('resumes 应按方向填写版本名或文件路径');
  if (typeof value.experience !== 'string') throw Error('experience 应为文本');
  for (const key of ['qa', 'jobQa']) {
    if (!Array.isArray(value[key]) || value[key].some(item => !object(item) || !words(item.keywords) || !words(item.avoid ?? []))) {
      throw Error(key + ' 请核对问题关键词与禁止表述');
    }
  }
  return value;
}

export function readProfile(directory = dataDir, required = false) {
  const file = profilePath(directory);
  if (!existsSync(file)) {
    if (required) throw Error('缺少 profile.json，请运行 node scripts/jobs.mjs init');
    return structuredClone(defaults);
  }
  let value;
  try {
    value = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw Error('无法读取 profile.json，请检查权限和 JSON 格式');
  }
  return validateProfile(value);
}

export function initProfile(directory = dataDir, initial = defaults) {
  try {
    writeFileSync(profilePath(directory), JSON.stringify(initial, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
}

export function saveProfile(directory, input) {
  const profile = validateProfile(input);
  const temporary = join(directory, randomUUID() + '.tmp');
  try {
    writeFileSync(temporary, JSON.stringify(profile, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
    renameSync(temporary, profilePath(directory));
  } finally {
    rmSync(temporary, { force: true });
  }
}
