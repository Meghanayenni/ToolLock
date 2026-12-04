// Deploys ToolRegistry. Usage:
//   npx hardhat run scripts/deploy.js --network localhost   (with `npx hardhat node` running)
//   npx hardhat run scripts/deploy.js --network sepolia     (SEPOLIA_PRIVATE_KEY in .env, wallet funded)
// Also writes the contract ABI to core/abi/ToolRegistry.json for the Python backend.
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { ethers, network } = hre;

const ABI_FILE = path.join(__dirname, "..", "..", "core", "abi", "ToolRegistry.json");

async function exportAbi() {
  const artifact = await hre.artifacts.readArtifact("ToolRegistry");
  fs.mkdirSync(path.dirname(ABI_FILE), { recursive: true });
  fs.writeFileSync(ABI_FILE, JSON.stringify(artifact.abi, null, 2) + "\n");
  console.log(`ABI written to: ${path.relative(process.cwd(), ABI_FILE)}`);
}

async function main() {
  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error(`no deployer account for ${network.name}: set SEPOLIA_PRIVATE_KEY in .env`);
  console.log(`Network:  ${network.name}`);
  console.log(`Deployer: ${deployer.address} (contract owner)`);

  const registry = await ethers.deployContract("ToolRegistry");
  await registry.waitForDeployment();
  const address = await registry.getAddress();
  const tx = registry.deploymentTransaction();

  console.log(`ToolRegistry deployed to: ${address}`);
  console.log(`Deploy tx: ${tx.hash}`);
  await exportAbi();
  if (network.name === "sepolia") {
    console.log(`Etherscan: https://sepolia.etherscan.io/address/${address}`);
    console.log(`\nPut this in your .env:\nSEPOLIA_REGISTRY_ADDRESS=${address}`);
  } else {
    console.log(`\nPut this in your .env:\nREGISTRY_ADDRESS=${address}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
