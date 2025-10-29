import React from 'react';

interface AudioPlayerProps {
  label: string;
  audioUrl: string;
}

const AudioPlayer: React.FC<AudioPlayerProps> = ({ label, audioUrl }) => {
  if (!audioUrl) {
    return null;
  }

  return (
    <div className="w-full flex flex-col items-center bg-gray-100 p-4 rounded-lg shadow-inner mb-4">
      <h3 className="text-xl font-semibold text-gray-800 mb-4">{label}</h3>
      <div className="w-full max-w-2xl bg-black rounded-lg overflow-hidden shadow-md">
        <audio controls src={audioUrl} className="w-full h-16">
          Your browser does not support the audio element.
        </audio>
      </div>
      <a
        href={audioUrl}
        download={`${label.toLowerCase().replace(/ /g, '_')}_recipe_voiceover.wav`}
        className="mt-4 px-6 py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 transition duration-300 shadow-md"
      >
        Download {label} Audio
      </a>
    </div>
  );
};

export default AudioPlayer;