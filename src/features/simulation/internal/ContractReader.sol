// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// Executes read-only queries and returns their results through a revert.
/// No deployment, storage writes, or probe balance changes survive the call.
contract ContractReader {
    struct Query { address target; bytes data; }
    struct Result { bool exists; bool success; bytes data; }

    error ReadResults(Result[] results);

    constructor(Query[] memory queries) {
        Result[] memory results = new Result[](queries.length);
        for (uint256 i; i < queries.length; ++i) {
            Query memory query = queries[i];
            bool exists = query.target.code.length != 0;
            (bool success, bytes memory data) = query.target.staticcall{gas: 100_000}(query.data);
            results[i] = Result(exists, success, data);
        }
        revert ReadResults(results);
    }
}
