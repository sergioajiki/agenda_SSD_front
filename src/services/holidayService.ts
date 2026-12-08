import { Holiday, HolidayImportResult, HolidayYear } from "@/models/Holiday";
import { ApiErrorResponse } from "@/models/ApiErrorResponse";
import api from "./api";
import axios from "axios";

/** Converte o erro do axios na mensagem do backend (campo detail), como os demais serviços. */
function toError(error: unknown, fallback: string): Error {
    if (axios.isAxiosError<ApiErrorResponse>(error)) {
        const apiDetail = error.response?.data?.detail;
        const apiMessage = error.response?.data?.message;
        return new Error(apiDetail || apiMessage || fallback);
    }
    if (error instanceof Error) {
        return new Error(error.message || fallback);
    }
    return new Error(fallback);
}

/**
 * 🔹 Feriados de from a to (aaaa-mm-dd, inclusive), em ordem de data.
 * Público — a TV da recepção busca sem estar logada. Período de até 400 dias.
 */
export const getHolidays = async (from: string, to: string): Promise<Holiday[]> => {
    try {
        const response = await api.get<Holiday[]>("/api/holidays", { params: { from, to } });
        return response.data;
    } catch (error: unknown) {
        throw toError(error, "Erro desconhecido ao carregar os feriados");
    }
};

/**
 * 🔹 Anos que têm feriados gravados, com a quantidade de cada um (público).
 */
export const getHolidayYears = async (): Promise<HolidayYear[]> => {
    try {
        const response = await api.get<HolidayYear[]>("/api/holidays/years");
        return response.data;
    } catch (error: unknown) {
        throw toError(error, "Erro desconhecido ao carregar os anos de feriados");
    }
};

/**
 * 🔹 Troca todos os feriados do ano pelos da lista (somente ADMIN). Nada é
 * gravado se alguma linha for recusada; lista vazia apaga o ano. Não mexe em
 * reuniões.
 */
export const replaceHolidayYear = async (year: number, items: Holiday[]): Promise<HolidayImportResult> => {
    try {
        const response = await api.put<HolidayImportResult>(`/api/holidays/${year}`, items);
        return response.data;
    } catch (error: unknown) {
        throw toError(error, `Erro desconhecido ao gravar os feriados de ${year}`);
    }
};

/**
 * 🔹 Inclui um feriado, sem mexer nos outros do ano (somente ADMIN).
 * Recusado se a data já tiver feriado.
 */
export const addHoliday = async (item: Holiday): Promise<Holiday> => {
    try {
        const response = await api.post<Holiday>("/api/holidays/day", item);
        return response.data;
    } catch (error: unknown) {
        throw toError(error, "Erro desconhecido ao incluir o feriado");
    }
};

/**
 * 🔹 Altera o feriado da data `date` (aaaa-mm-dd). A data do item pode ser
 * outra: o feriado muda de dia, se ela estiver livre (somente ADMIN).
 */
export const updateHoliday = async (date: string, item: Holiday): Promise<Holiday> => {
    try {
        const response = await api.put<Holiday>(`/api/holidays/day/${date}`, item);
        return response.data;
    } catch (error: unknown) {
        throw toError(error, "Erro desconhecido ao alterar o feriado");
    }
};

/** 🔹 Exclui o feriado da data (somente ADMIN). Não mexe em reuniões. */
export const deleteHoliday = async (date: string): Promise<void> => {
    try {
        await api.delete(`/api/holidays/day/${date}`);
    } catch (error: unknown) {
        throw toError(error, "Erro desconhecido ao excluir o feriado");
    }
};
