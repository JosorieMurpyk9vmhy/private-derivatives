// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { FHE, euint32, euint64, ebool } from "@fhevm/solidity/lib/FHE.sol";
import { SepoliaConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract PrivateDerivativesFHE is SepoliaConfig {

    struct EncryptedPosition {
        uint256 id;
        euint64 encryptedAmount;
        euint64 encryptedMargin;
        euint32 encryptedType; // 0=futures, 1=options
        uint256 timestamp;
    }

    struct DecryptedPosition {
        uint256 amount;
        uint256 margin;
        uint8 positionType;
        bool isRevealed;
    }

    uint256 public positionCount;
    mapping(uint256 => EncryptedPosition) public encryptedPositions;
    mapping(uint256 => DecryptedPosition) public decryptedPositions;

    mapping(string => euint32) private encryptedPositionStats;
    string[] private positionTypeList;

    mapping(uint256 => uint256) private requestToPositionId;

    event PositionOpened(uint256 indexed id, uint256 timestamp);
    event DecryptionRequested(uint256 indexed id);
    event PositionDecrypted(uint256 indexed id);
    event LiquidationTriggered(uint256 indexed id);

    modifier onlyTrader(uint256 positionId) {
        _;
    }

    function openEncryptedPosition(
        euint64 encryptedAmount,
        euint64 encryptedMargin,
        euint32 encryptedType
    ) public {
        positionCount += 1;
        uint256 newId = positionCount;

        encryptedPositions[newId] = EncryptedPosition({
            id: newId,
            encryptedAmount: encryptedAmount,
            encryptedMargin: encryptedMargin,
            encryptedType: encryptedType,
            timestamp: block.timestamp
        });

        decryptedPositions[newId] = DecryptedPosition({
            amount: 0,
            margin: 0,
            positionType: 0,
            isRevealed: false
        });

        emit PositionOpened(newId, block.timestamp);
    }

    function requestPositionDecryption(uint256 positionId) public onlyTrader(positionId) {
        EncryptedPosition storage position = encryptedPositions[positionId];
        require(!decryptedPositions[positionId].isRevealed, "Already decrypted");

        bytes32[] memory ciphertexts = new bytes32[](3);
        ciphertexts[0] = FHE.toBytes32(position.encryptedAmount);
        ciphertexts[1] = FHE.toBytes32(position.encryptedMargin);
        ciphertexts[2] = FHE.toBytes32(position.encryptedType);

        uint256 reqId = FHE.requestDecryption(ciphertexts, this.decryptPosition.selector);
        requestToPositionId[reqId] = positionId;

        emit DecryptionRequested(positionId);
    }

    function decryptPosition(
        uint256 requestId,
        bytes memory cleartexts,
        bytes memory proof
    ) public {
        uint256 positionId = requestToPositionId[requestId];
        require(positionId != 0, "Invalid request");

        EncryptedPosition storage ePos = encryptedPositions[positionId];
        DecryptedPosition storage dPos = decryptedPositions[positionId];
        require(!dPos.isRevealed, "Already decrypted");

        FHE.checkSignatures(requestId, cleartexts, proof);

        uint256[] memory results = abi.decode(cleartexts, (uint256[]));

        dPos.amount = results[0];
        dPos.margin = results[1];
        dPos.positionType = uint8(results[2]);
        dPos.isRevealed = true;

        string memory typeKey = dPos.positionType == 0 ? "FUTURES" : "OPTIONS";

        if (!FHE.isInitialized(encryptedPositionStats[typeKey])) {
            encryptedPositionStats[typeKey] = FHE.asEuint32(0);
            positionTypeList.push(typeKey);
        }
        encryptedPositionStats[typeKey] = FHE.add(encryptedPositionStats[typeKey], FHE.asEuint32(1));

        emit PositionDecrypted(positionId);
    }

    function triggerLiquidation(uint256 positionId) public {
        emit LiquidationTriggered(positionId);
    }

    function getDecryptedPosition(uint256 positionId) public view returns (
        uint256 amount,
        uint256 margin,
        uint8 positionType,
        bool isRevealed
    ) {
        DecryptedPosition storage pos = decryptedPositions[positionId];
        return (pos.amount, pos.margin, pos.positionType, pos.isRevealed);
    }

    function getEncryptedPositionStats(string memory typeKey) public view returns (euint32) {
        return encryptedPositionStats[typeKey];
    }

    function requestStatsDecryption(string memory typeKey) public {
        euint32 count = encryptedPositionStats[typeKey];
        require(FHE.isInitialized(count), "Type not found");

        bytes32[] memory ciphertexts = new bytes32[](1);
        ciphertexts[0] = FHE.toBytes32(count);

        uint256 reqId = FHE.requestDecryption(ciphertexts, this.decryptStats.selector);
        requestToPositionId[reqId] = bytes32ToUint(keccak256(abi.encodePacked(typeKey)));
    }

    function decryptStats(
        uint256 requestId,
        bytes memory cleartexts,
        bytes memory proof
    ) public {
        uint256 typeHash = requestToPositionId[requestId];
        string memory typeKey = getTypeFromHash(typeHash);

        FHE.checkSignatures(requestId, cleartexts, proof);

        uint32 count = abi.decode(cleartexts, (uint32));
    }

    function bytes32ToUint(bytes32 b) private pure returns (uint256) {
        return uint256(b);
    }

    function getTypeFromHash(uint256 hash) private view returns (string memory) {
        for (uint i = 0; i < positionTypeList.length; i++) {
            if (bytes32ToUint(keccak256(abi.encodePacked(positionTypeList[i]))) == hash) {
                return positionTypeList[i];
            }
        }
        revert("Type not found");
    }
}