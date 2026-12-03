const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

describe("ToolRegistry", function () {
  const toolKey = ethers.keccak256(ethers.toUtf8Bytes("weather:get_weather"));
  const defHash = ethers.sha256(ethers.toUtf8Bytes("clean definition"));
  const otherHash = ethers.sha256(ethers.toUtf8Bytes("changed definition"));

  async function deployFixture() {
    const [owner, stranger] = await ethers.getSigners();
    const registry = await ethers.deployContract("ToolRegistry");
    return { registry, owner, stranger };
  }

  it("sets the deployer as owner", async function () {
    const { registry, owner } = await loadFixture(deployFixture);
    expect(await registry.owner()).to.equal(owner.address);
  });

  it("verify returns true after approve", async function () {
    const { registry } = await loadFixture(deployFixture);
    await registry.approve(toolKey, defHash, 10);
    expect(await registry.verify(toolKey, defHash)).to.equal(true);
  });

  it("verify returns false for a different hash", async function () {
    const { registry } = await loadFixture(deployFixture);
    await registry.approve(toolKey, defHash, 10);
    expect(await registry.verify(toolKey, otherHash)).to.equal(false);
  });

  it("verify returns false for an unknown tool", async function () {
    const { registry } = await loadFixture(deployFixture);
    expect(await registry.verify(toolKey, defHash)).to.equal(false);
  });

  it("revoke makes verify return false", async function () {
    const { registry } = await loadFixture(deployFixture);
    await registry.approve(toolKey, defHash, 10);
    await registry.revoke(toolKey);
    expect(await registry.verify(toolKey, defHash)).to.equal(false);
  });

  it("getApproval returns the stored record", async function () {
    const { registry, owner } = await loadFixture(deployFixture);
    await registry.approve(toolKey, defHash, 42);
    const a = await registry.getApproval(toolKey);
    expect(a.defHash).to.equal(defHash);
    expect(a.approver).to.equal(owner.address);
    expect(a.timestamp).to.equal(await time.latest());
    expect(a.riskScore).to.equal(42);
    expect(a.active).to.equal(true);
  });

  it("emits ToolApproved with correct args", async function () {
    const { registry, owner } = await loadFixture(deployFixture);
    const ts = (await time.latest()) + 100;
    await time.setNextBlockTimestamp(ts);
    await expect(registry.approve(toolKey, defHash, 7))
      .to.emit(registry, "ToolApproved")
      .withArgs(toolKey, defHash, owner.address, 7, ts);
  });

  it("emits ToolRevoked with correct args", async function () {
    const { registry, owner } = await loadFixture(deployFixture);
    await registry.approve(toolKey, defHash, 7);
    const ts = (await time.latest()) + 100;
    await time.setNextBlockTimestamp(ts);
    await expect(registry.revoke(toolKey))
      .to.emit(registry, "ToolRevoked")
      .withArgs(toolKey, owner.address, ts);
  });

  it("re-approve with a new hash replaces the old one", async function () {
    const { registry } = await loadFixture(deployFixture);
    await registry.approve(toolKey, defHash, 10);
    await registry.approve(toolKey, otherHash, 20);
    expect(await registry.verify(toolKey, defHash)).to.equal(false);
    expect(await registry.verify(toolKey, otherHash)).to.equal(true);
  });

  it("reverts when a non-owner calls approve", async function () {
    const { registry, stranger } = await loadFixture(deployFixture);
    await expect(registry.connect(stranger).approve(toolKey, defHash, 10))
      .to.be.revertedWithCustomError(registry, "OwnableUnauthorizedAccount")
      .withArgs(stranger.address);
  });

  it("reverts when a non-owner calls revoke", async function () {
    const { registry, stranger } = await loadFixture(deployFixture);
    await registry.approve(toolKey, defHash, 10);
    await expect(registry.connect(stranger).revoke(toolKey))
      .to.be.revertedWithCustomError(registry, "OwnableUnauthorizedAccount")
      .withArgs(stranger.address);
  });

  it("reverts on risk score above 100", async function () {
    const { registry } = await loadFixture(deployFixture);
    await expect(registry.approve(toolKey, defHash, 101))
      .to.be.revertedWithCustomError(registry, "InvalidRiskScore")
      .withArgs(101);
  });

  it("reverts when revoking a tool that is not approved", async function () {
    const { registry } = await loadFixture(deployFixture);
    await expect(registry.revoke(toolKey))
      .to.be.revertedWithCustomError(registry, "NotApproved")
      .withArgs(toolKey);
  });
});
