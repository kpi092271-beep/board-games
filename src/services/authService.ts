export interface User {
  id: string;
  password: string;
  nickname: string;
  gold: number;
  bestBombStage: number;
  wins: {
    chess: number;
    gomoku: number;
    baduk: number;
  };
  createdAt: string;
}

const USERS_KEY = 'users';
const CURRENT_USER_KEY = 'currentUser';

export const authService = {
  // Get all registered users from localStorage ('users' key)
  getUsers(): User[] {
    try {
      const data = localStorage.getItem(USERS_KEY);
      if (!data) {
        // Seed default guest/demo user for instant testing if completely empty
        const initialUsers: User[] = [
          {
            id: 'player1',
            password: '123',
            nickname: '네온게이머',
            gold: 1500,
            bestBombStage: 5,
            wins: { chess: 1, gomoku: 2, baduk: 0 },
            createdAt: new Date().toISOString(),
          },
        ];
        localStorage.setItem(USERS_KEY, JSON.stringify(initialUsers));
        return initialUsers;
      }
      return JSON.parse(data) as User[];
    } catch {
      return [];
    }
  },

  // Save users array to localStorage ('users' key)
  saveUsers(users: User[]): void {
    try {
      localStorage.setItem(USERS_KEY, JSON.stringify(users));
    } catch (e) {
      console.error('Failed to save users to localStorage', e);
    }
  },

  // Get currently logged-in user
  getCurrentUser(): User | null {
    try {
      const id = localStorage.getItem(CURRENT_USER_KEY);
      if (!id) return null;
      const users = this.getUsers();
      return users.find(u => u.id === id) || null;
    } catch {
      return null;
    }
  },

  // Sign up
  register(id: string, password: string, nickname: string): { success: boolean; message: string; user?: User } {
    const trimmedId = id.trim();
    const trimmedNick = nickname.trim();
    const trimmedPass = password.trim();

    if (!trimmedId || !trimmedPass || !trimmedNick) {
      return { success: false, message: '모든 항목을 입력해 주세요.' };
    }
    if (trimmedId.length < 3) {
      return { success: false, message: '아이디는 3자 이상이어야 합니다.' };
    }
    if (trimmedPass.length < 3) {
      return { success: false, message: '비밀번호는 3자 이상이어야 합니다.' };
    }

    const users = this.getUsers();
    if (users.some(u => u.id.toLowerCase() === trimmedId.toLowerCase())) {
      return { success: false, message: '이미 존재하는 아이디입니다.' };
    }

    const newUser: User = {
      id: trimmedId,
      password: trimmedPass,
      nickname: trimmedNick,
      gold: 1000, // Starting bonus
      bestBombStage: 1,
      wins: { chess: 0, gomoku: 0, baduk: 0 },
      createdAt: new Date().toISOString(),
    };

    users.push(newUser);
    this.saveUsers(users);
    localStorage.setItem(CURRENT_USER_KEY, newUser.id);
    return { success: true, message: '회원가입이 완료되었습니다!', user: newUser };
  },

  // Login
  login(id: string, password: string): { success: boolean; message: string; user?: User } {
    const trimmedId = id.trim();
    const trimmedPass = password.trim();

    if (!trimmedId || !trimmedPass) {
      return { success: false, message: '아이디와 비밀번호를 입력해 주세요.' };
    }

    const users = this.getUsers();
    const user = users.find(u => u.id.toLowerCase() === trimmedId.toLowerCase() && u.password === trimmedPass);

    if (!user) {
      return { success: false, message: '아이디 또는 비밀번호가 일치하지 않습니다.' };
    }

    localStorage.setItem(CURRENT_USER_KEY, user.id);
    return { success: true, message: '로그인 성공!', user };
  },

  // Logout
  logout(): void {
    localStorage.removeItem(CURRENT_USER_KEY);
  },

  // Add Gold to currently logged-in user
  addGold(amount: number): User | null {
    const current = this.getCurrentUser();
    if (!current) return null;

    const users = this.getUsers();
    const index = users.findIndex(u => u.id === current.id);
    if (index === -1) return null;

    users[index].gold = Math.max(0, users[index].gold + amount);
    this.saveUsers(users);
    return users[index];
  },

  // Record win
  recordWin(game: 'chess' | 'gomoku' | 'baduk', goldReward = 300): User | null {
    const current = this.getCurrentUser();
    if (!current) return null;

    const users = this.getUsers();
    const index = users.findIndex(u => u.id === current.id);
    if (index === -1) return null;

    users[index].gold += goldReward;
    users[index].wins[game] = (users[index].wins[game] || 0) + 1;
    this.saveUsers(users);
    return users[index];
  },

  // Update bomb dodge record
  updateBombRecord(stage: number, goldReward = 50): User | null {
    const current = this.getCurrentUser();
    if (!current) return null;

    const users = this.getUsers();
    const index = users.findIndex(u => u.id === current.id);
    if (index === -1) return null;

    users[index].gold += goldReward;
    if (stage > users[index].bestBombStage) {
      users[index].bestBombStage = stage;
    }
    this.saveUsers(users);
    return users[index];
  },
};
