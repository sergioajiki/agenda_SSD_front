import {
    DisplaySettingsResponse,
    DisplaySettingsRequest,
} from "@/models/DisplaySettings";
import { ApiErrorResponse } from "@/models/ApiErrorResponse";
import api from "./api";
import axios from "axios";

/**
 * 🔹 Lê a configuração atual da tela de recepção (público — o próprio
 * /display busca isso sem estar logado).
 */
export const getDisplaySettings = async (): Promise<DisplaySettingsResponse> => {
    try {
        const response = await api.get<DisplaySettingsResponse>("/api/display-settings");
        return response.data;
    } catch (error: unknown) {
        if (axios.isAxiosError<ApiErrorResponse>(error)) {
            const apiDetail = error.response?.data?.detail;
            const apiMessage = error.response?.data?.message;

            throw new Error(apiDetail || apiMessage || "Erro desconhecido ao carregar configuração da tela");
        }

        if (error instanceof Error) {
            throw new Error(error.message || "Erro inesperado ao carregar configuração da tela");
        }

        throw new Error("Erro desconhecido ao carregar configuração da tela");
    }
};

/**
 * 🔹 Atualiza modo e velocidade da tela de recepção (somente ADMIN).
 * @param data Nova configuração
 */
export const updateDisplaySettings = async (
    data: DisplaySettingsRequest
): Promise<DisplaySettingsResponse> => {
    try {
        const response = await api.put<DisplaySettingsResponse>("/api/display-settings", data);
        return response.data;
    } catch (error: unknown) {
        if (axios.isAxiosError<ApiErrorResponse>(error)) {
            const apiDetail = error.response?.data?.detail;
            const apiMessage = error.response?.data?.message;

            throw new Error(apiDetail || apiMessage || "Erro desconhecido ao atualizar configuração da tela");
        }

        if (error instanceof Error) {
            throw new Error(error.message || "Erro inesperado ao atualizar configuração da tela");
        }

        throw new Error("Erro desconhecido ao atualizar configuração da tela");
    }
};
