// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title ToolRegistry
/// @notice Records the SHA-256 fingerprint of each approved MCP tool definition.
///         Only the owner (the ToolLock backend key) can approve or revoke.
contract ToolRegistry {
    struct Approval {
        bytes32 defHash;
        address approver;
        uint64 timestamp;
        uint8 riskScore;
        bool active;
    }

    address public immutable owner;

    mapping(bytes32 => Approval) public approvals; // toolKey => latest approval

    event ToolApproved(bytes32 indexed toolKey, bytes32 defHash, address indexed approver, uint8 riskScore, uint64 timestamp);
    event ToolRevoked(bytes32 indexed toolKey, address indexed by, uint64 timestamp);

    error OwnableUnauthorizedAccount(address account);
    error InvalidRiskScore(uint8 riskScore);
    error NotApproved(bytes32 toolKey);

    modifier onlyOwner() {
        if (msg.sender != owner) revert OwnableUnauthorizedAccount(msg.sender);
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    /// @notice Approve (or re-approve) a tool definition.
    function approve(bytes32 toolKey, bytes32 defHash, uint8 riskScore) external onlyOwner {
        if (riskScore > 100) revert InvalidRiskScore(riskScore);
        uint64 nowTs = uint64(block.timestamp);
        approvals[toolKey] = Approval(defHash, msg.sender, nowTs, riskScore, true);
        emit ToolApproved(toolKey, defHash, msg.sender, riskScore, nowTs);
    }

    /// @notice Revoke the current approval for a tool.
    function revoke(bytes32 toolKey) external onlyOwner {
        if (!approvals[toolKey].active) revert NotApproved(toolKey);
        approvals[toolKey].active = false;
        emit ToolRevoked(toolKey, msg.sender, uint64(block.timestamp));
    }

    function getApproval(bytes32 toolKey) external view returns (Approval memory) {
        return approvals[toolKey];
    }

    /// @notice True only if the tool is actively approved and the hash matches.
    function verify(bytes32 toolKey, bytes32 defHash) external view returns (bool) {
        Approval storage a = approvals[toolKey];
        return a.active && a.defHash == defHash;
    }
}
