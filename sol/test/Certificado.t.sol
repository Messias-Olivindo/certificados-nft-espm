// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IERC721Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {Certificado} from "../src/Certificado.sol";

contract CertificadoTest is Test {
    event Locked(uint256 tokenId);

    Certificado cert;
    address dono = makeAddr("dono");
    address aluno = makeAddr("aluno");
    address outro = makeAddr("outro");

    function setUp() public {
        cert = new Certificado(dono);
    }

    function _emitir(address to, string memory uri) internal returns (uint256) {
        vm.prank(dono);
        return cert.safeMint(to, uri);
    }

    function test_safeMint_soPeloDono() public {
        vm.prank(outro);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, outro));
        cert.safeMint(aluno, "ipfs://x");

        uint256 id = _emitir(aluno, "ipfs://x");
        assertEq(cert.ownerOf(id), aluno);
    }

    function test_locked() public {
        uint256 id = _emitir(aluno, "ipfs://x");
        assertTrue(cert.locked(id));

        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, 99));
        cert.locked(99);
    }

    function test_seletorDoErro() public pure {
        assertEq(Certificado.CertificadoIntransferivel.selector, bytes4(0x45cfbb0f));
    }

    function test_transferFrom_reverte() public {
        uint256 id = _emitir(aluno, "ipfs://x");
        vm.prank(aluno);
        vm.expectRevert(Certificado.CertificadoIntransferivel.selector);
        cert.transferFrom(aluno, outro, id);
        assertEq(cert.ownerOf(id), aluno);
    }

    function test_safeTransferFrom_reverte() public {
        uint256 id = _emitir(aluno, "ipfs://x");
        vm.prank(aluno);
        vm.expectRevert(Certificado.CertificadoIntransferivel.selector);
        cert.safeTransferFrom(aluno, outro, id);
    }

    function test_safeTransferFromComData_reverte() public {
        uint256 id = _emitir(aluno, "ipfs://x");
        vm.prank(aluno);
        vm.expectRevert(Certificado.CertificadoIntransferivel.selector);
        cert.safeTransferFrom(aluno, outro, id, "dados");
    }

    function test_transferPorAprovado_reverte() public {
        uint256 id = _emitir(aluno, "ipfs://x");
        vm.prank(aluno);
        cert.approve(outro, id);
        vm.prank(outro);
        vm.expectRevert(Certificado.CertificadoIntransferivel.selector);
        cert.transferFrom(aluno, outro, id);
    }

    function test_supportsInterface() public view {
        assertTrue(cert.supportsInterface(0xb45a3c0e)); // IERC5192
        assertTrue(cert.supportsInterface(0x80ac58cd)); // ERC721
        assertFalse(cert.supportsInterface(0xffffffff));
    }

    function test_emiteLocked() public {
        vm.expectEmit(address(cert));
        emit Locked(0);
        _emitir(aluno, "ipfs://x");
    }

    function test_tokenURI_eIdsSequenciais() public {
        assertEq(_emitir(aluno, "ipfs://a"), 0);
        assertEq(_emitir(outro, "ipfs://b"), 1);
        assertEq(_emitir(aluno, "ipfs://c"), 2);
        assertEq(cert.tokenURI(0), "ipfs://a");
        assertEq(cert.tokenURI(1), "ipfs://b");
        assertEq(cert.tokenURI(2), "ipfs://c");
    }
}
