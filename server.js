require("dotenv").config();
const path = require("path");
const express = require("express");
const cors = require("cors");

const { processarMensagemPaciente } = require("./index.js");
const {
    obterPaciente,
    carregarTodosPacientes,
    removerPaciente,
    registrarMensagemClinica,
    buscarUltimasMensagens
} = require("./src/storage/pacientesStore.js");

const app = express();
const PORTA = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ==========================================
// 1. HEALTHCHECK
// ==========================================
app.get("/health", (req, res) => {
    res.json({
        status: "ok",
        servico: "clinica-academica-api",
        timestamp: new Date().toISOString()
    });
});

// ==========================================
// 2. ATENDIMENTO / CHAT COM O PACIENTE
// ==========================================
app.post("/api/chat", async (req, res) => {
    try {
        const { pacienteId = "paciente_padrao", mensagem, mensagensAnteriores = [] } = req.body || {};

        if (!mensagem || typeof mensagem !== "string" || !mensagem.trim()) {
            return res.status(400).json({
                erro: "O campo 'mensagem' é obrigatório e deve ser um texto não vazio."
            });
        }

        const resultado = await processarMensagemPaciente({
            pacienteId,
            mensagem,
            mensagensAnteriores
        });

        await registrarMensagemClinica({
            pacienteId: resultado.pacienteId,
            papel: "usuario",
            conteudo: mensagem.trim(),
            risco: Boolean(resultado.risco)
        });

        await registrarMensagemClinica({
            pacienteId: resultado.pacienteId,
            papel: "agente",
            especialista: resultado.encaminhamento || null,
            conteudo: resultado.resposta || "",
            risco: Boolean(resultado.risco)
        });

        const historicoSerializado = (resultado.mensagens || []).map((msg) => ({
            tipo: typeof msg._getType === "function" ? msg._getType() : "mensagem",
            conteudo: msg.content
        }));

        return res.json({
            pacienteId: resultado.pacienteId,
            resposta: resultado.resposta,
            encaminhamento: resultado.encaminhamento,
            risco: resultado.risco,
            totalInteracoes: resultado.totalInteracoes,
            resumoClinico: resultado.resumoClinico,
            mensagens: historicoSerializado
        });
    } catch (erro) {
        console.error("❌ [API /api/chat] Erro:", erro);
        return res.status(500).json({
            erro: "Falha ao processar o atendimento clínico.",
            detalhes: erro.message
        });
    }
});

// ==========================================
// 3. CONSULTAR, CRIAR E EXCLUIR PACIENTE
// ==========================================
app.get("/api/pacientes", (req, res) => {
    try {
        const todos = carregarTodosPacientes();
        const lista = Object.values(todos).map((p) => ({
            pacienteId: p.pacienteId,
            criadoEm: p.criadoEm,
            atualizadoEm: p.atualizadoEm,
            ultimoEncaminhamento: p.ultimoEncaminhamento,
            totalInteracoes: p.totalInteracoes,
            possuiProntuario: Boolean(p.resumoClinico)
        }));

        return res.json({ total: lista.length, pacientes: lista });
    } catch (erro) {
        return res.status(500).json({ erro: "Erro ao listar pacientes.", detalhes: erro.message });
    }
});

app.get("/api/pacientes/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const todos = carregarTodosPacientes();

        if (!todos[id]) {
            return res.status(404).json({ erro: `Paciente '${id}' não encontrado.` });
        }

        const ultimasMensagens = await buscarUltimasMensagens(id, 4);

        return res.json({
            ...todos[id],
            ultimasMensagens
        });
    } catch (erro) {
        return res.status(500).json({ erro: "Erro ao buscar prontuário.", detalhes: erro.message });
    }
});

app.post("/api/pacientes", (req, res) => {
    try {
        const { pacienteId } = req.body || {};
        if (!pacienteId || typeof pacienteId !== "string" || !pacienteId.trim()) {
            return res.status(400).json({ erro: "O campo 'pacienteId' é obrigatório." });
        }

        const paciente = obterPaciente(pacienteId.trim());
        return res.status(201).json(paciente);
    } catch (erro) {
        return res.status(500).json({ erro: "Erro ao registrar paciente.", detalhes: erro.message });
    }
});

app.delete("/api/pacientes/:id", (req, res) => {
    try {
        const { id } = req.params;
        const removido = removerPaciente(id);

        if (!removido) {
            return res.status(404).json({ erro: `Paciente '${id}' não encontrado.` });
        }

        return res.json({ status: "ok", mensagem: `Paciente '${id}' removido com sucesso.` });
    } catch (erro) {
        return res.status(500).json({ erro: "Erro ao remover paciente.", detalhes: erro.message });
    }
});

app.listen(PORTA, () => {
    console.log(`\n🚀 Clínica Acadêmica API rodando em http://localhost:${PORTA}`);
    console.log(`   - GET    http://localhost:${PORTA}/health`);
    console.log(`   - POST   http://localhost:${PORTA}/api/chat`);
    console.log(`   - GET    http://localhost:${PORTA}/api/pacientes`);
    console.log(`   - GET    http://localhost:${PORTA}/api/pacientes/:id`);
    console.log(`   - DELETE http://localhost:${PORTA}/api/pacientes/:id\n`);
});