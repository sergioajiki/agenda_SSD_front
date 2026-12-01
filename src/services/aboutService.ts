import api from "./api";
import { AboutData } from "@/models/About";

/** Aba "Sobre" do monitoramento — só ADMIN (o token vai pelo interceptor do api). */
export const getAbout = async (): Promise<AboutData> => {
  const response = await api.get<AboutData>("/api/admin/about");
  return response.data;
};
