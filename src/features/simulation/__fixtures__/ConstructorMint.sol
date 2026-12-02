// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

contract ConstructorMint {
    event Transfer(address indexed from, address indexed to, uint256 amount);
    error MintRefused();

    mapping(address => uint256) public balanceOf;

    constructor(bool refuse) {
        if (refuse) revert MintRefused();
        balanceOf[msg.sender] = 7;
        emit Transfer(address(0), msg.sender, 7);
    }
}
