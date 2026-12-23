# Changelog

## [0.12.0](https://github.com/danielsdian/mcp-superlogica-imobiliarias/compare/core-v0.11.0...core-v0.12.0) (2026-12-23)


### Adicionado

* **core:** anuncia um nome legível no handshake e aceita MCP_NOME ([#244](https://github.com/danielsdian/mcp-superlogica-imobiliarias/issues/244)) ([60883c7](https://github.com/danielsdian/mcp-superlogica-imobiliarias/commit/60883c76c5983b3ecb938123fa31e512539fde58383a391ffca5e2a2c6f17316))


### Corrigido

* **core:** não mascara o código de energia do imóvel como CPF ([#247](https://github.com/danielsdian/mcp-superlogica-imobiliarias/issues/247)) ([80ad77c](https://github.com/danielsdian/mcp-superlogica-imobiliarias/commit/80ad77c015aa6d32d74af508132e3f7aae1b558fb7054e853a953ba1435e22ed))

## [0.11.0](https://github.com/danielsdian/mcp-superlogica-imobiliarias/compare/core-v0.10.0...core-v0.11.0) (2026-12-22)


### Adicionado

* **erp:** ritmo e nova tentativa nas rajadas barradas pela Superlógica ([#235](https://github.com/danielsdian/mcp-superlogica-imobiliarias/issues/235)) ([c229c7b](https://github.com/danielsdian/mcp-superlogica-imobiliarias/commit/c229c7b5bf33ac5a89e664ac4db0052c7262faffb824005966a7fadf99ac4a9e))


### Corrigido

* **erp:** limite de 450 e parâmetros explicados nas descrições ([#234](https://github.com/danielsdian/mcp-superlogica-imobiliarias/issues/234)) ([0d5ed09](https://github.com/danielsdian/mcp-superlogica-imobiliarias/commit/0d5ed097e3a05e6f6654245743cd665691d8494142ff7027687dee046f54d7ba))

## [0.10.0](https://github.com/danielsdian/mcp-superlogica-imobiliarias/compare/core-v0.9.1...core-v0.10.0) (2026-12-22)


### Adicionado

* **core:** anuncia a versão do conector no handshake MCP ([#230](https://github.com/danielsdian/mcp-superlogica-imobiliarias/issues/230)) ([fcc3916](https://github.com/danielsdian/mcp-superlogica-imobiliarias/commit/fcc391642aa74d561635787387bc5a43b7cf9df69980385bb7701709508da590))

## [0.9.1](https://github.com/danielsdian/mcp-superlogica-imobiliarias/compare/core-v0.9.0...core-v0.9.1) (2026-12-22)


### Dependências

* bump @modelcontextprotocol/server from 2.5.0 to 2.6.0 ([#221](https://github.com/danielsdian/mcp-superlogica-imobiliarias/issues/221)) ([175ba60](https://github.com/danielsdian/mcp-superlogica-imobiliarias/commit/175ba60a136272f7d721c9dd642ffbf18d0dc94745c9098730cc53ecb4644370))

## [0.9.0](https://github.com/danielsdian/mcp-superlogica-imobiliarias/compare/core-v0.8.0...core-v0.9.0) (2026-12-22)


### Adicionado

* **whatsapp:** healthcheck nas imagens da ponte, do MCP e do whisper ([#213](https://github.com/danielsdian/mcp-superlogica-imobiliarias/issues/213)) ([186288e](https://github.com/danielsdian/mcp-superlogica-imobiliarias/commit/186288ee2e0bc69de096673f103779f7078890a2ea76e6051c020ffd4fea2641))

## [0.8.0](https://github.com/danielsdian/mcp-imobiliarias/compare/core-v0.7.1...core-v0.8.0) (2026-12-21)


### Adicionado

* **erp:** descrições e outputSchema da segunda revisão do Glama ([#208](https://github.com/danielsdian/mcp-imobiliarias/issues/208)) ([06d2b7b](https://github.com/danielsdian/mcp-imobiliarias/commit/06d2b7b2ceafb3b6e6343e1793ffa9eeb30dba776ffd8fc4b3f18e65ff3e2dee))

## [0.7.1](https://github.com/danielsdian/mcp-imobiliarias/compare/core-v0.7.0...core-v0.7.1) (2026-12-21)


### Corrigido

* **whatsapp:** compila a ponte na release sem o builder_go_slsa3 ([#202](https://github.com/danielsdian/mcp-imobiliarias/issues/202)) ([a09dfd6](https://github.com/danielsdian/mcp-imobiliarias/commit/a09dfd67c3985c8d24d6615b703b4a0696a308d3130387f892053ff3e8100678))

## [0.7.0](https://github.com/danielsdian/mcp-imobiliarias/compare/core-v0.6.0...core-v0.7.0) (2026-12-20)


### Adicionado

* **scaza:** conector somente leitura para a API da Scaza ([#184](https://github.com/danielsdian/mcp-imobiliarias/issues/184)) ([570bc46](https://github.com/danielsdian/mcp-imobiliarias/commit/570bc46d45c2b2b34c870e4f8906c47496dc22b125e0d48c0fd9e8f8caa21398))

## [0.6.0](https://github.com/danielsdian/mcp-imobiliarias/compare/core-v0.5.2...core-v0.6.0) (2026-12-14)


### Adicionado

* **security:** processo de VEX (OpenVEX) e publicação nas releases ([#69](https://github.com/danielsdian/mcp-imobiliarias/issues/69)) ([b065e0d](https://github.com/danielsdian/mcp-imobiliarias/commit/b065e0d18a42d258e1a9d7e00626fcad7e26594d3219ccae146865a42b80f146))


### Corrigido

* **core:** mascara o CNPJ alfanumérico em texto livre e em campos de documento ([#79](https://github.com/danielsdian/mcp-imobiliarias/issues/79)) ([549e5a3](https://github.com/danielsdian/mcp-imobiliarias/commit/549e5a3c7e469b5dc013ed6be15519899415b5542fcb3a70fc150c3d2d327bbf))

## [0.5.2](https://github.com/danielsdian/mcp-imobiliarias/compare/core-v0.5.1...core-v0.5.2) (2026-12-14)


### Corrigido

* **core:** log de início do OAuth sem nada derivado da configuração ([#62](https://github.com/danielsdian/mcp-imobiliarias/issues/62)) ([c347b9c](https://github.com/danielsdian/mcp-imobiliarias/commit/c347b9ccb1f3a8b508890c6c46cfc99cd7fde5de9fc2fc245c6e2ba58599185c))
* **whatsapp:** tira pip, setuptools, wheel e ensurepip da imagem do MCP ([#59](https://github.com/danielsdian/mcp-imobiliarias/issues/59)) ([98d023d](https://github.com/danielsdian/mcp-imobiliarias/commit/98d023db563814f002b65a575663d9ea2e7934ac1658f0fb0dffb06bf6fcf35a))

## [0.5.1](https://github.com/danielsdian/mcp-imobiliarias/compare/core-v0.5.0...core-v0.5.1) (2026-12-14)


### Corrigido

* **core:** tira o emissor OAuth do log, VERSION 0.5.0, hash sem chaves undefined e telefones 0800 ([003df60](https://github.com/danielsdian/mcp-imobiliarias/commit/003df603a2f48528df8c585bfc70f078345205ee4ef216ad1aee9271e5b5bfd3))
* **google:** valida nome, resposta não JSON e documenta a escrita ([003df60](https://github.com/danielsdian/mcp-imobiliarias/commit/003df603a2f48528df8c585bfc70f078345205ee4ef216ad1aee9271e5b5bfd3))
* **whatsapp:** corrige CVEs das imagens (setuptools, apt) e tira o npm da imagem Node ([003df60](https://github.com/danielsdian/mcp-imobiliarias/commit/003df603a2f48528df8c585bfc70f078345205ee4ef216ad1aee9271e5b5bfd3))

## [0.5.0](https://github.com/danielsdian/mcp-imobiliarias/compare/core-v0.4.0...core-v0.5.0) (2026-12-14)


### Adicionado

* limite de chamadas por usuário no HTTP e OAuth 2.1 no MCP do WhatsApp ([#48](https://github.com/danielsdian/mcp-imobiliarias/issues/48)) ([8ff5abe](https://github.com/danielsdian/mcp-imobiliarias/commit/8ff5abee5627c1b5658913566249104031fbb2acd019960ddb1378fd6780164d))
