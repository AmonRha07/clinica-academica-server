const fs = require("fs");
const path = require("path");

const PASTA_DADOS = path.join(__dirname, "../../data");
const ARQUIVO_PACIENTES = path.join(PASTA_DADOS, "pacientes.json");

function garantirArquivo() {
    if (!fs.existsSync(PASTA_DADOS)) {
        fs.mkdirSync(PASTA_DADOS, { recursive: true });
    }
    if (!fs.existsSync(ARQUIVO_PACIENTES)) {
        fs.writeFileSync(ARQUIVO_PACIENTES, JSON.stringify({}, null, 2), "utf8");
    }
}

function carregarTodosPacientes() {
    garantirArquivo();
    const bruto = fs.readFileSync(ARQUIVO_PACIENTES, "utf8");
    try {
        return JSON.parse(bruto || "{}");
    } catch {
        return {};
    }
}

function salvarTodosPacientes(dados) {
    garantirArquivo();
    fs.writeFileSync(ARQUIVO_PACIENTES, JSON.stringify(dados, null, 2), "utf8");
}

function obterPaciente(pacienteId) {
    if (!pacienteId || typeof pacienteId !== "string") {
        throw new Error("O 'pacienteId' é obrigatório para persistência.");
    }

    const todos = carregarTodosPacientes();
    if (!todos[pacienteId]) {
        todos[pacienteId] = {
            pacienteId,
            criadoEm: new Date().toISOString(),
            atualizadoEm: new Date().toISOString(),
            resumoClinico: "",
            ultimoEncaminhamento: "triagem",
            totalInteracoes: 0
        };
        salvarTodosPacientes(todos);
    }

    return todos[pacienteId];
}

function salvarEvolucaoPaciente(pacienteId, { resumoClinico, encaminhamento, risco }) {
    const todos = carregarTodosPacientes();
    const atual = todos[pacienteId] || {
        pacienteId,
        criadoEm: new Date().toISOString(),
        resumoClinico: "",
        ultimoEncaminhamento: "triagem",
        totalInteracoes: 0
    };

    todos[pacienteId] = {
        ...atual,
        atualizadoEm: new Date().toISOString(),
        resumoClinico: resumoClinico ?? atual.resumoClinico,
        ultimoEncaminhamento: risco ? "bloqueado_emergencia" : (encaminhamento ?? atual.ultimoEncaminhamento),
        totalInteracoes: risco ? atual.totalInteracoes : (atual.totalInteracoes || 0) + 1
    };

    salvarTodosPacientes(todos);
    return todos[pacienteId];
}

module.exports = {
    obterPaciente,
    salvarEvolucaoPaciente,
    carregarTodosPacientes
};