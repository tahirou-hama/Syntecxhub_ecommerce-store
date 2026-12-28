import api from "../../api/axios";

const AUTH_ENDPOINT = "/auth";

const register = async (userData) => {
  const response = await api.post(
    `${AUTH_ENDPOINT}/register`,
    userData,
  );

  return response.data.data;
};

const login = async (credentials) => {
  const response = await api.post(
    `${AUTH_ENDPOINT}/login`,
    credentials,
  );

  return response.data.data;
};

const refreshSession = async () => {
  const response = await api.post(`${AUTH_ENDPOINT}/refresh`);

  return response.data.data;
};

const logout = async () => {
  const response = await api.post(`${AUTH_ENDPOINT}/logout`);

  return response.data;
};

const authService = {
  register,
  login,
  refreshSession,
  logout,
};

export default authService;
