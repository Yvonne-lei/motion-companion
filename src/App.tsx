import { Route, Routes } from 'react-router-dom'
import { ChallengePage } from './pages/ChallengePage'
import { ExerciseMusicLibraryPage } from './pages/ExerciseMusicLibraryPage'
import { ExerciseModePage } from './pages/ExerciseModePage'
import { HomePage } from './pages/HomePage'
import { MediaLibraryPage } from './pages/MediaLibraryPage'
import './App.css'
import './motion-theme.css'
import './viewport-layout.css'
import './phone-training.css'
import './dance-scoring.css'

function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/dance" element={<MediaLibraryPage />} />
      <Route path="/exercise" element={<ExerciseModePage />} />
      <Route path="/exercise/music" element={<ExerciseMusicLibraryPage />} />
      <Route path="/challenge" element={<ChallengePage />} />
    </Routes>
  )
}

export default App
