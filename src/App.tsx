import { useState, useEffect } from 'react';
import { GameId } from './types';
import { Navbar } from './components/Navbar';
import { Lobby } from './components/Lobby';
import { ChessGame } from './components/games/chess/ChessGame';
import { GomokuGame } from './components/games/gomoku/GomokuGame';
import { BadukGame } from './components/games/baduk/BadukGame';
import { BombDodgeGame } from './components/games/bombDodge/BombDodgeGame';
import { AuthModal } from './components/auth/AuthModal';
import { authService, User } from './services/authService';

export default function App() {
  const [currentGame, setCurrentGame] = useState<GameId>('lobby');
  const [currentUser, setCurrentUser] = useState<User | null>(() => authService.getCurrentUser());
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  useEffect(() => {
    // Prompt login/register modal popup on initial arrival if not logged in
    const user = authService.getCurrentUser();
    if (!user) {
      setIsAuthModalOpen(true);
    }
  }, []);

  const handleLogout = () => {
    authService.logout();
    setCurrentUser(null);
    setIsAuthModalOpen(true);
  };

  const handleAuthSuccess = (user: User) => {
    setCurrentUser(user);
    setIsAuthModalOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500 selection:text-black">
      {/* Top Navigation Bar with Nickname, Gold, and Logout */}
      <Navbar
        currentGame={currentGame}
        onSelectGame={setCurrentGame}
        currentUser={currentUser}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onLogout={handleLogout}
      />

      {/* Main Game Screen Router */}
      <main className="flex-1 flex flex-col w-full">
        {currentGame === 'lobby' && (
          <Lobby
            onSelectGame={setCurrentGame}
            currentUser={currentUser}
            onOpenAuth={() => setIsAuthModalOpen(true)}
          />
        )}
        {currentGame === 'chess' && (
          <ChessGame
            onBackToLobby={() => {
              setCurrentUser(authService.getCurrentUser());
              setCurrentGame('lobby');
            }}
          />
        )}
        {currentGame === 'gomoku' && (
          <GomokuGame
            onBackToLobby={() => {
              setCurrentUser(authService.getCurrentUser());
              setCurrentGame('lobby');
            }}
          />
        )}
        {currentGame === 'baduk' && (
          <BadukGame
            onBackToLobby={() => {
              setCurrentUser(authService.getCurrentUser());
              setCurrentGame('lobby');
            }}
          />
        )}
        {currentGame === 'bomb' && (
          <BombDodgeGame
            onBackToLobby={() => {
              setCurrentUser(authService.getCurrentUser());
              setCurrentGame('lobby');
            }}
          />
        )}
      </main>

      {/* Login & Register Modal Popup */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />
    </div>
  );
}
