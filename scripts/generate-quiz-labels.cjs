const { writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { categories } = require("../data/concepts.json");

const labels = Object.fromEntries(categories.flatMap(({ subCategories = [] }) =>
  subCategories.map(({ subCategoryKey, subCategoryName }) => [subCategoryKey, subCategoryName])
));
const output = JSON.stringify(labels) + "\n";

if (require.main === module) {
  writeFileSync(join(__dirname, "../data/quiz-labels.json"), output);
}
module.exports = output;
