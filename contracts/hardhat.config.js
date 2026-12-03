require("@nomicfoundation/hardhat-toolbox");
const { subtask } = require("hardhat/config");
const { TASK_TEST_GET_TEST_FILES } = require("hardhat/builtin-tasks/task-names");

// Windows fix: Node caches modules by exact path, so "d:\" and "D:\" load two
// copies of chai and the tests lose the Hardhat matchers. Give the test files the
// same drive-letter casing as this config file.
subtask(TASK_TEST_GET_TEST_FILES).setAction(async (args, hre, runSuper) => {
  const files = await runSuper(args);
  if (process.platform !== "win32") return files;
  return files.map((f) => f.replace(/^[a-zA-Z]:/, __dirname.slice(0, 2)));
});

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: "0.8.20",
  networks: {
    localhost: { url: "http://127.0.0.1:8545" },
  },
};
