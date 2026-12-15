const fs = require("fs");
const path = require("path");
const { createClient } = require("@supabase/supabase-js");

const DIRETORIO_DADOS = path.join(__dirname, "..", "..", "data");
const ARQUIVO_PACIENTES = path.join(DIRETORIO_DADOS, "pacientes.json");

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

const supabase = SUPABASE_URL && SUPABASE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } })
    : null;

function supabaseAtivo() {
    return Boolean(supabase);
}

function garantirArquivo() {
    if (!fs.existsSync(DIRETORIO_DADOS)) {
        fs.mkdirSync(DIRETORIO_DADOS, { recursive: true });
    }
    if (!fs.existsSync(ARQUIVO_PACIENTES)) {
        fs.writeFileSync(ARQUIVO_PACIENTES, JSON.stringify({}, null, 2), "utf-8");
    }
}

function carregarTodosPacientes() {
    garantirArquivo();
    const conteudo = fs.readFileSync(ARQUIVO_PACIENTES, "utf-8");
    return JSON.parse(conteudo || "{}");
}

function salvarTodosPacientes(dados) {
    garantirArquivo();
    fs.writeFileSync(ARQUIVO_PACIENTES, JSON.stringify(dados, null, 2), "utf-8");
}

function mapearLinhaParaPaciente(row) {
    return {
        pacienteId: row.paciente_id,
        criadoEm: row.criado_em,
        atualizadoEm: row.atualizado_em,
        resumoClinico: row.resumo_clinico || "",
        ultimoEncaminhamento: row.ultimo_encaminhamento || "triagem",
        totalInteracoes: row.total_interacoes ?? 0
    };
}

async function sincronizarPacienteNoSupabase(paciente) {
    if (!supabase) return;

    const { error } = await supabase
        .from("pacientes")
        .upsert(
            {
                paciente_id: paciente.pacienteId,
                criado_em: paciente.criadoEm,
                atualizado_em: paciente.atualizadoEm,
                resumo_clinico: paciente.resumoClinico || "",
                ultimo_encaminhamento: paciente.ultimoEncaminhamento || "triagem",
                total_interacoes: paciente.totalInteracoes ?? 0
            },
            { onConflict: "paciente_id" }
        );

    if (error) {
        console.error("⚠️ [Supabase upsert paciente] Erro:", error.message);
    }
}

async function removerPacienteNoSupabase(pacienteId) {
    if (!supabase) return;

    const { error } = await supabase
        .from("pacientes")
        .delete()
        .eq("paciente_id", pacienteId);

    if (error) {
        console.error("⚠️ [Supabase delete paciente] Erro:", error.message);
    }
}

async function registrarMensagemClinica({ pacienteId, papel, especialista = null, conteudo, risco = false }) {
    if (!supabase || !conteudo) return;

    obterPaciente(pacienteId);

    const { error } = await supabase
        .from("mensagens")
        .insert({
            paciente_id: pacienteId,
            papel,
            especialista,
            conteudo,
            risco: Boolean(risco)
        });

    if (error) {
        console.error("⚠️ [Supabase insert mensagem] Erro:", error.message);
    }
}

async function buscarUltimasMensagens(pacienteId, limite = 4) {
    if (!supabase || !pacienteId) return [];

    const { data, error } = await supabase
        .from("mensagens")
        .select("*")
        .eq("paciente_id", pacienteId);

    if (error) {
        console.error("⚠️ [Supabase select mensagens] Erro:", error.message);
        return [];
    }

    const linhas = Array.isArray(data) ? data : [];
    linhas.sort((a, b) => {
        const da = new Date(a.criado_em || a.created_at || 0).getTime();
        const db = new Date(b.criado_em || b.created_at || 0).getTime();
        if (da !== db) return da - db;
        return (a.id || 0) - (b.id || 0);
    });

    return linhas.slice(-limite);
}

function obterPaciente(pacienteId = "paciente_padrao") {
    const pacientes = carregarTodosPacientes();

    if (!pacientes[pacienteId]) {
        const agora = new Date().toISOString();
        pacientes[pacienteId] = {
            pacienteId,
            criadoEm: agora,
            atualizadoEm: agora,
            resumoClinico: "",
            ultimoEncaminhamento: "triagem",
            totalInteracoes: 0
        };
        salvarTodosPacientes(pacientes);
        sincronizarPacienteNoSupabase(pacientes[pacienteId]);
    }

    return pacientes[pacienteId];
}

function salvarEvolucaoPaciente(pacienteId, { resumoClinico, ultimoEncaminhamento }) {
    const pacientes = carregarTodosPacientes();
    const atual = obterPaciente(pacienteId);

    pacientes[pacienteId] = {
        ...atual,
        atualizadoEm: new Date().toISOString(),
        resumoClinico: resumoClinico !== undefined ? resumoClinico : atual.resumoClinico,
        ultimoEncaminhamento: ultimoEncaminhamento || atual.ultimoEncaminhamento,
        totalInteracoes: (atual.totalInteracoes || 0) + 1
    };

    salvarTodosPacientes(pacientes);
    sincronizarPacienteNoSupabase(pacientes[pacienteId]);
    return pacientes[pacienteId];
}

function removerPaciente(pacienteId) {
    const pacientes = carregarTodosPacientes();
    if (!pacientes[pacienteId]) {
        return false;
    }
    delete pacientes[pacienteId];
    salvarTodosPacientes(pacientes);
    removerPacienteNoSupabase(pacienteId);
    return true;
}

module.exports = {
    obterPaciente,
    salvarEvolucaoPaciente,
    carregarTodosPacientes,
    removerPaciente,
    registrarMensagemClinica,
    buscarUltimasMensagens,
    supabaseAtivo,
    mapearLinhaParaPaciente
};