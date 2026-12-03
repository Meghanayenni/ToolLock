// Deploys ToolRegistry. Usage (with `npx hardhat node` running in another terminal):
//   npx hardhat run scripts/deploy.js --network localhost
const { ethers, network } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log(`Network:  ${network.name}`);
  console.log(`Deployer: ${deployer.address} (contract owner)`);

  const registry = await ethers.deployContract("ToolRegistry");
  await registry.waitForDeployment();
  const address = await registry.getAddress();
  const tx = registry.deploymentTransaction();

  console.log(`ToolRegistry deployed to: ${address}`);
  console.log(`Deploy tx: ${tx.hash}`);
  console.log(`\nPut this in your .env:\nREGISTRY_ADDRESS=${address}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
