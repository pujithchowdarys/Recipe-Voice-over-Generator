import React, { useState, useCallback, useEffect } from 'react';
import { generateRecipeText, translateRecipeText, generateAudioForText, LANGUAGE_VOICE_MAP } from './services/geminiService';
import { RecipeData } from './types';
import LoadingSpinner from './components/LoadingSpinner';
import AudioPlayer from './components/AudioPlayer'; // New AudioPlayer component

const App: React.FC = () => {
  const [dishName, setDishName] = useState<string>('');
  const [recipeData, setRecipeData] = useState<RecipeData | null>(null);
  const [audioUrls, setAudioUrls] = useState<Record<string, string | null>>({}); // Stores audio URL for each language
  const [loadingText, setLoadingText] = useState<boolean>(false);
  const [loadingAudio, setLoadingAudio] = useState<boolean>(false); // Unified loading for audio generation
  const [error, setError] = useState<string | null>(null);
  const [apiKeySelected, setApiKeySelected] = useState<boolean | null>(null);
  const allLanguages = Object.keys(LANGUAGE_VOICE_MAP);
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(allLanguages); // All languages selected by default

  const checkApiKey = useCallback(async () => {
    try {
      const hasKey = await window.aistudio.hasSelectedApiKey();
      setApiKeySelected(hasKey);
    } catch (e) {
      console.error("Error checking API key:", e);
      setApiKeySelected(false);
      setError("Failed to check API key status. Please ensure your browser supports the AISTudio API.");
    }
  }, []);

  useEffect(() => {
    checkApiKey();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectApiKey = useCallback(async () => {
    try {
      await window.aistudio.openSelectKey();
      setApiKeySelected(true);
    } catch (e) {
      console.error("Error opening API key selection dialog:", e);
      setError("Failed to open API key selection dialog.");
      setApiKeySelected(false);
    }
  }, []);

  const handleLanguageToggle = (language: string) => {
    setSelectedLanguages(prev =>
      prev.includes(language)
        ? prev.filter(lang => lang !== language)
        : [...prev, language]
    );
  };

  const handleGenerateRecipe = useCallback(async () => {
    if (!dishName.trim()) {
      setError("Please enter a dish name.");
      return;
    }
    if (apiKeySelected === null || !apiKeySelected) {
      setError("Please select your API key first.");
      return;
    }
    if (selectedLanguages.length === 0) {
      setError("Please select at least one language for the voice-over.");
      return;
    }

    setError(null);
    setRecipeData(null);
    setAudioUrls({});

    let englishRecipe: RecipeData;
    setLoadingText(true);
    try {
      // Step 1: Generate Recipe Text in English
      englishRecipe = await generateRecipeText(dishName);
      setRecipeData(englishRecipe);
    } catch (e: any) {
      console.error('Generation Error:', e);
      setError(e.message || "An unexpected error occurred during recipe text generation.");
      if (e.message.includes("API key issue: Requested entity was not found.")) {
        setApiKeySelected(false);
      }
      setLoadingText(false);
      return;
    } finally {
      setLoadingText(false);
    }

    setLoadingAudio(true);
    const generatedAudioUrls: Record<string, string | null> = {};
    try {
      for (const lang of selectedLanguages) {
        let currentRecipe: RecipeData = englishRecipe;

        // Translate if not English
        if (lang !== 'English') {
          setError(`Translating recipe to ${lang}...`); // Provide specific feedback
          currentRecipe = await translateRecipeText(englishRecipe, lang);
          setRecipeData(currentRecipe); // Update recipe data with the translated one for display
        }
        setError(null); // Clear translation message if successful

        // Combine recipe details into a single string for TTS
        const audioText = `This is a recipe for ${currentRecipe.dishName}.
        Here are the ingredients: ${currentRecipe.ingredients.join('. ')}.
        Now, let's proceed with the cooking steps: ${currentRecipe.procedure.map((step, i) => `Step ${i + 1}: ${step}`).join('. ')}.
        Regarding its health aspects: ${currentRecipe.healthInfo}.`;

        // Step 2: Generate Audio for the recipe text
        setError(`Generating audio for ${lang}...`); // Provide specific feedback
        const audioUrl = await generateAudioForText(audioText, lang);
        generatedAudioUrls[lang] = audioUrl;
        setAudioUrls({ ...generatedAudioUrls }); // Update as we go
        setError(null); // Clear audio generation message if successful
      }
    } catch (e: any) {
      console.error('Generation Error:', e);
      setError(e.message || "An unexpected error occurred during audio generation.");
      if (e.message.includes("API key issue: Requested entity was not found.")) {
        setApiKeySelected(false);
      }
    } finally {
      setLoadingAudio(false);
    }
  }, [dishName, apiKeySelected, selectedLanguages]);

  const isLoading = loadingText || loadingAudio;

  return (
    <div className="min-h-screen flex flex-col items-center p-4 bg-gray-50">
      <h1 className="text-4xl font-extrabold text-blue-700 mt-8 mb-6 text-center">
        🍽️ Recipe Voice-over Generator 🗣️
      </h1>
      <p className="text-lg text-gray-600 mb-8 text-center max-w-2xl">
        Enter a dish name, and let AI generate a detailed cooking voice-over for you in multiple languages!
      </p>

      {/* Show API Key selection prompt only if key has not been selected or check failed */}
      {apiKeySelected !== null && !apiKeySelected && (
        <div className="bg-yellow-100 border-l-4 border-yellow-500 text-yellow-700 p-4 mb-6 rounded-md shadow-sm max-w-xl text-center">
          <p className="font-bold mb-2">API Key Required</p>
          <p className="mb-4">
            Please select your API key to use the Gemini models for text-to-speech.
            A link to the billing documentation can be found <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noopener noreferrer" className="text-yellow-800 underline hover:text-yellow-900">here</a>.
          </p>
          <button
            onClick={handleSelectApiKey}
            className="px-6 py-3 bg-yellow-600 text-white font-semibold rounded-lg hover:bg-yellow-700 transition duration-300 shadow-md"
          >
            Select Gemini API Key
          </button>
        </div>
      )}

      <div className="w-full max-w-3xl bg-white p-8 rounded-xl shadow-lg mb-8">
        <div className="mb-6">
          <label htmlFor="dishName" className="block text-gray-700 text-sm font-bold mb-2">
            Dish Name:
          </label>
          <input
            id="dishName"
            type="text"
            value={dishName}
            onChange={(e) => setDishName(e.target.value)}
            placeholder="e.g., Spaghetti Carbonara, Vegan Stir-fry"
            className="shadow appearance-none border rounded-lg w-full py-3 px-4 text-gray-700 leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition duration-200"
          />
        </div>

        <div className="mb-6">
          <h3 className="block text-gray-700 text-sm font-bold mb-2">Select Voice-over Languages:</h3>
          <div className="flex flex-wrap gap-4">
            {allLanguages.map(lang => (
              <label key={lang} className="inline-flex items-center">
                <input
                  type="checkbox"
                  className="form-checkbox h-5 w-5 text-blue-600"
                  checked={selectedLanguages.includes(lang)}
                  onChange={() => handleLanguageToggle(lang)}
                  disabled={isLoading}
                />
                <span className="ml-2 text-gray-700">{lang}</span>
              </label>
            ))}
          </div>
        </div>

        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-md relative mb-6" role="alert">
            <strong className="font-bold">Error! </strong>
            <span className="block sm:inline">{error}</span>
          </div>
        )}

        <button
          onClick={handleGenerateRecipe}
          disabled={isLoading || !dishName.trim() || !apiKeySelected || selectedLanguages.length === 0}
          className={`w-full px-8 py-4 rounded-lg text-lg font-bold text-white transition duration-300 ${
            (isLoading || !dishName.trim() || !apiKeySelected || selectedLanguages.length === 0)
              ? 'bg-blue-300 cursor-not-allowed'
              : 'bg-blue-600 hover:bg-blue-700 shadow-lg'
          }`}
        >
          {isLoading ? 'Generating...' : 'Generate Recipe Voice-over'}
        </button>
      </div>

      {isLoading && (
        <LoadingSpinner
          message={
            loadingText
              ? "Generating recipe details..."
              : loadingAudio
              ? (error && (error.startsWith("Translating") || error.startsWith("Generating audio")))
                ? error
                : "Translating and generating audio for languages..."
              : "Generating..."
          }
        />
      )}

      {recipeData && (
        <div className="w-full max-w-3xl bg-white p-8 rounded-xl shadow-lg mb-8">
          <h2 className="text-3xl font-bold text-gray-800 mb-6 text-center">{recipeData.dishName}</h2>

          <div className="mb-8">
            <h3 className="text-2xl font-semibold text-blue-700 mb-4 border-b-2 border-blue-200 pb-2">Ingredients</h3>
            <ul className="list-disc list-inside space-y-2 text-gray-700 text-lg">
              {recipeData.ingredients.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="mb-8">
            <h3 className="text-2xl font-semibold text-blue-700 mb-4 border-b-2 border-blue-200 pb-2">Procedure</h3>
            <ol className="list-decimal list-inside space-y-3 text-gray-700 text-lg">
              {recipeData.procedure.map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ol>
          </div>

          <div>
            <h3 className="text-2xl font-semibold text-blue-700 mb-4 border-b-2 border-blue-200 pb-2">Health Information</h3>
            <p className="text-gray-700 text-lg leading-relaxed">{recipeData.healthInfo}</p>
          </div>
        </div>
      )}

      {Object.keys(audioUrls).length > 0 && (
        <div className="w-full max-w-3xl bg-white p-8 rounded-xl shadow-lg">
          <h2 className="text-3xl font-bold text-gray-800 mb-6 text-center">Generated Voice-overs</h2>
          {Object.entries(audioUrls).map(([lang, url]) =>
            url ? <AudioPlayer key={lang} label={`${lang} Voice-over`} audioUrl={url} /> : null
          )}
        </div>
      )}

    </div>
  );
};

export default App;