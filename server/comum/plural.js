/** @param {number} quantidade @param {string} singular @param {string} plural @returns {string} ex.: "1 senha", "3 senhas" */
const comPlural = (quantidade, singular, plural) => `${quantidade} ${quantidade === 1 ? singular : plural}`;

module.exports = { comPlural };
