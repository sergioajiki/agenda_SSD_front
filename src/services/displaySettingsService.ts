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

/**
 * 🔹 Envia a imagem do banner (somente ADMIN). Substitui a anterior e devolve
 * a configuração já com o novo bannerVersion.
 * @param file PNG ou JPG de até 1 MB
 */
export const uploadBanner = async (file: File): Promise<DisplaySettingsResponse> => {
    try {
        const formData = new FormData();
        formData.append("file", file);
        // Sem Content-Type manual: o navegador monta o multipart com o boundary.
        const response = await api.post<DisplaySettingsResponse>("/api/display-settings/banner", formData);
        return response.data;
    } catch (error: unknown) {
        if (axios.isAxiosError<ApiErrorResponse>(error)) {
            const apiDetail = error.response?.data?.detail;
            const apiMessage = error.response?.data?.message;

            throw new Error(apiDetail || apiMessage || "Erro desconhecido ao enviar a imagem");
        }

        if (error instanceof Error) {
            throw new Error(error.message || "Erro inesperado ao enviar a imagem");
        }

        throw new Error("Erro desconhecido ao enviar a imagem");
    }
};

/**
 * 🔹 Remove a imagem do banner e desativa a exibição (somente ADMIN).
 */
export const deleteBanner = async (): Promise<DisplaySettingsResponse> => {
    try {
        const response = await api.delete<DisplaySettingsResponse>("/api/display-settings/banner");
        return response.data;
    } catch (error: unknown) {
        if (axios.isAxiosError<ApiErrorResponse>(error)) {
            const apiDetail = error.response?.data?.detail;
            const apiMessage = error.response?.data?.message;

            throw new Error(apiDetail || apiMessage || "Erro desconhecido ao remover a imagem");
        }

        if (error instanceof Error) {
            throw new Error(error.message || "Erro inesperado ao remover a imagem");
        }

        throw new Error("Erro desconhecido ao remover a imagem");
    }
};

/**
 * 🔹 URL absoluta da imagem do banner. Um <img> não passa pelo axios, então
 * a base precisa vir do próprio cliente (mesma resolução de host/porta).
 * @param version bannerVersion atual — imagem nova = URL nova (cache da TV)
 */
export const getBannerUrl = (version: number): string =>
    `${api.defaults.baseURL}/api/display-settings/banner?v=${version}`;
