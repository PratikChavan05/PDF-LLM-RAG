import { useState, useRef } from "react";
import { Upload, Send, FileText, MessageCircle, AlertCircle, CheckCircle, Brain, Database, Zap, Copy, RefreshCw } from "lucide-react";

function App() {
  const [file, setFile] = useState(null);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [uploadStatus, setUploadStatus] = useState(null);
  const [pdfInfo, setPdfInfo] = useState(null);
  const fileInputRef = useRef(null);

  const uploadPDF = async () => {
    if (!file) {
      setUploadStatus({ type: "error", message: "Please select a PDF file first" });
      return;
    }

    setIsUploading(true);
    setUploadStatus(null);
    setMessages([]); // Clear previous messages
    setPdfInfo(null);
    
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("http://localhost:8000/upload_pdf/", {
        method: 'POST',
        body: formData,
      });
      
      const data = await res.json();
      
      if (res.ok) {
        setUploadStatus({ type: "success", message: data.message });
        setPdfInfo({
          filename: data.filename,
          chunks: data.chunks_created
        });
      } else {
        setUploadStatus({ type: "error", message: data.detail || "Upload failed. Please try again." });
      }
    } catch (error) {
      setUploadStatus({ type: "error", message: "Upload failed. Please check your connection and try again." });
    } finally {
      setIsUploading(false);
    }
  };

  const askQuestion = async () => {
    if (!question.trim()) {
      return;
    }

    const currentQuestion = question;
    setIsAsking(true);
    setQuestion(""); // Clear input immediately
    
    // Add user message
    const userMessage = {
      type: 'user',
      content: currentQuestion,
      timestamp: new Date()
    };
    setMessages(prev => [...prev, userMessage]);
    
    try {
      const res = await fetch("http://localhost:8000/ask/", {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: currentQuestion }),
      });
      
      const data = await res.json();
      
      const aiMessage = {
        type: 'ai',
        content: data.answer || data.detail || "No response received",
        context: data.context_used,
        timestamp: new Date(),
        isError: !res.ok
      };
      
      setMessages(prev => [...prev, aiMessage]);
    } catch (error) {
      const errorMessage = {
        type: 'ai',
        content: "Error: Failed to get answer. Please check your connection and try again.",
        timestamp: new Date(),
        isError: true
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsAsking(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !isAsking) {
      askQuestion();
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
  };

  const clearChat = () => {
    setMessages([]);
  };

  const formatAnswer = (text) => {
    // Simple formatting for bullet points and line breaks
    return text.split('\n').map((line, index) => {
      if (line.trim().startsWith('•') || line.trim().startsWith('-') || line.trim().startsWith('*')) {
        return (
          <li key={index} className="ml-4 mb-1">
            {line.trim().substring(1).trim()}
          </li>
        );
      }
      return line.trim() ? (
        <p key={index} className="mb-2 last:mb-0">
          {line}
        </p>
      ) : null;
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      {/* Animated background */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -inset-10 opacity-20">
          <div className="absolute top-1/4 left-1/4 w-72 h-72 bg-purple-500 rounded-full mix-blend-multiply filter blur-xl animate-blob"></div>
          <div className="absolute top-1/3 right-1/4 w-72 h-72 bg-yellow-500 rounded-full mix-blend-multiply filter blur-xl animate-blob animation-delay-2000"></div>
          <div className="absolute bottom-1/4 left-1/3 w-72 h-72 bg-pink-500 rounded-full mix-blend-multiply filter blur-xl animate-blob animation-delay-4000"></div>
        </div>
      </div>

      <div className="relative z-10 py-8 px-4">
        <div className="max-w-6xl mx-auto">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="flex items-center justify-center mb-6">
              <div className="relative">
                <Brain className="h-12 w-12 text-purple-400 mr-4" />
                <Zap className="h-6 w-6 text-yellow-400 absolute -top-1 -right-1 animate-pulse" />
              </div>
              <h1 className="text-5xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
                AI PDF Assistant
              </h1>
            </div>
            <p className="text-xl text-gray-300 max-w-2xl mx-auto leading-relaxed">
              Upload your PDF documents and have intelligent conversations powered by 
              <span className="text-purple-400 font-semibold"> Gemini AI</span> and 
              <span className="text-blue-400 font-semibold"> FAISS</span> vector search
            </p>
          </div>

          <div className="grid lg:grid-cols-3 gap-8">
            {/* Upload Section */}
            <div className="lg:col-span-1">
              <div className="bg-white/10 backdrop-blur-lg rounded-3xl shadow-2xl p-6 border border-white/20">
                <div className="flex items-center mb-6">
                  <Upload className="h-6 w-6 text-purple-400 mr-3" />
                  <h2 className="text-xl font-semibold text-white">Upload PDF</h2>
                </div>
                
                <div className="space-y-4">
                  <div className="relative">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf"
                      onChange={(e) => {
                        setFile(e.target.files[0]);
                        setUploadStatus(null);
                      }}
                      className="block w-full text-sm text-gray-300 file:mr-4 file:py-3 file:px-6 file:rounded-xl file:border-0 file:text-sm file:font-medium file:bg-purple-500/20 file:text-purple-300 hover:file:bg-purple-500/30 file:transition-all cursor-pointer backdrop-blur-sm"
                    />
                  </div>
                  
                  {file && (
                    <div className="flex items-center p-4 bg-white/5 rounded-xl border border-white/10">
                      <FileText className="h-5 w-5 text-purple-400 mr-3 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-white truncate font-medium">{file.name}</p>
                        <p className="text-xs text-gray-400">
                          {(file.size / 1024 / 1024).toFixed(2)} MB
                        </p>
                      </div>
                    </div>
                  )}
                  
                  <button
                    onClick={uploadPDF}
                    disabled={!file || isUploading}
                    className="w-full flex items-center justify-center py-4 px-6 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 disabled:from-gray-500 disabled:to-gray-600 text-white font-semibold rounded-xl transition-all duration-300 disabled:cursor-not-allowed transform hover:scale-105 disabled:hover:scale-100"
                  >
                    {isUploading ? (
                      <>
                        <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <Upload className="h-4 w-4 mr-2" />
                        Upload & Process
                      </>
                    )}
                  </button>

                  {/* Upload Status Display */}
                  {uploadStatus && (
                    <div className={`flex items-start p-4 rounded-xl border ${
                      uploadStatus.type === 'success' 
                        ? 'bg-green-500/10 text-green-300 border-green-500/30' 
                        : 'bg-red-500/10 text-red-300 border-red-500/30'
                    }`}>
                      {uploadStatus.type === 'success' ? (
                        <CheckCircle className="h-5 w-5 mr-3 flex-shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="h-5 w-5 mr-3 flex-shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="text-sm font-medium">{uploadStatus.message}</p>
                        
                      </div>
                    </div>
                  )}

                  {/* PDF Info Display */}
                  {pdfInfo && (
                    <div className="bg-gradient-to-r from-blue-500/10 to-purple-500/10 border border-blue-500/20 rounded-xl p-4">
                      <div className="flex items-center mb-2">
                        <Database className="h-4 w-4 text-blue-400 mr-2" />
                        <span className="text-sm font-medium text-blue-300">Document Ready</span>
                      </div>
                      <div className="text-xs text-gray-300 space-y-1">
                        <div>📄 {pdfInfo.filename}</div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Chat Section */}
            <div className="lg:col-span-2">
              <div className="bg-white/10 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/20 h-[600px] flex flex-col">
                {/* Chat Header */}
                <div className="flex items-center justify-between p-6 border-b border-white/10">
                  <div className="flex items-center">
                    <MessageCircle className="h-6 w-6 text-blue-400 mr-3" />
                    <h2 className="text-xl font-semibold text-white">AI Conversation</h2>
                  </div>
                  {messages.length > 0 && (
                    <button
                      onClick={clearChat}
                      className="px-4 py-2 text-sm text-gray-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg transition-colors"
                    >
                      Clear Chat
                    </button>
                  )}
                </div>
                
                {/* Messages Area */}
                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                  {messages.length === 0 ? (
                    <div className="text-center text-gray-400 mt-20">
                      <Brain className="h-16 w-16 mx-auto mb-4 opacity-50" />
                      <p className="text-lg mb-2">Ready to answer your questions</p>
                      <p className="text-sm">Upload a PDF and start asking questions about its content</p>
                    </div>
                  ) : (
                    messages.map((message, index) => (
                      <div key={index} className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[80%] ${
                          message.type === 'user'
                            ? 'bg-gradient-to-r from-purple-500 to-pink-500'
                            : message.isError
                            ? 'bg-red-500/20 border border-red-500/30'
                            : 'bg-white/10 border border-white/20'
                        } rounded-2xl p-4 backdrop-blur-sm`}>
                          {message.type === 'user' ? (
                            <div className="text-white">
                              <p className="font-medium">{message.content}</p>
                            </div>
                          ) : (
                            <div>
                              <div className="flex items-center mb-2">
                                <div className="h-6 w-6 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full flex items-center justify-center mr-2">
                                  <Brain className="h-3 w-3 text-white" />
                                </div>
                                <span className="text-sm font-medium text-blue-300">AI Assistant</span>
                                <button
                                  onClick={() => copyToClipboard(message.content)}
                                  className="ml-auto p-1 hover:bg-white/10 rounded transition-colors"
                                >
                                  <Copy className="h-4 w-4 text-gray-400 hover:text-white" />
                                </button>
                              </div>
                              <div className={`prose prose-invert max-w-none ${
                                message.isError ? 'text-red-300' : 'text-gray-100'
                              }`}>
                                <div className="space-y-2">
                                  {formatAnswer(message.content)}
                                </div>
                              </div>
                              <div className="mt-3 text-xs text-gray-500">
                                {message.timestamp.toLocaleTimeString()}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                  
                  {/* Thinking Animation */}
                  {isAsking && (
                    <div className="flex justify-start">
                      <div className="bg-white/10 border border-white/20 rounded-2xl p-4 backdrop-blur-sm">
                        <div className="flex items-center">
                          <div className="h-6 w-6 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full flex items-center justify-center mr-2">
                            <Brain className="h-3 w-3 text-white" />
                          </div>
                          <span className="text-sm font-medium text-blue-300 mr-3">AI is thinking</span>
                          <div className="flex space-x-1">
                            <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce"></div>
                            <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{animationDelay: '0.1s'}}></div>
                            <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{animationDelay: '0.2s'}}></div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                
                {/* Input Area */}
                <div className="p-6 border-t border-white/10">
                  <div className="flex space-x-4">
                    <div className="flex-1 relative">
                      <input
                        type="text"
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        onKeyPress={handleKeyPress}
                        placeholder="Ask anything about your PDF..."
                        disabled={!pdfInfo || isAsking}
                        className="w-full px-6 py-4 bg-white/5 border border-white/20 rounded-2xl focus:ring-2 focus:ring-blue-500/50 focus:border-transparent outline-none transition-all duration-200 text-white placeholder-gray-400 backdrop-blur-sm disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                    </div>
                    <button
                      onClick={askQuestion}
                      disabled={!question.trim() || !pdfInfo || isAsking}
                      className="px-6 py-4 bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-600 hover:to-purple-600 disabled:from-gray-500 disabled:to-gray-600 text-white font-medium rounded-2xl transition-all duration-200 disabled:cursor-not-allowed transform hover:scale-105 disabled:hover:scale-100"
                    >
                      <Send className="h-5 w-5" />
                    </button>
                  </div>
                  
                  {!pdfInfo && (
                    <p className="text-xs text-gray-400 mt-2 text-center">
                      Upload a PDF first to start asking questions
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="mt-12 text-center">
            <div className="flex items-center justify-center space-x-6 text-gray-400 text-sm">
              <div className="flex items-center">
                <Brain className="h-4 w-4 mr-1" />
                Gemini AI
              </div>
              <div className="flex items-center">
                <Database className="h-4 w-4 mr-1" />
                FAISS Vector DB
              </div>
              <div className="flex items-center">
                <Zap className="h-4 w-4 mr-1" />
                Real-time Processing
              </div>
            </div>
          </div>
        </div>
      </div>

      <style jsx>{`
        @keyframes blob {
          0% {
            transform: translate(0px, 0px) scale(1);
          }
          33% {
            transform: translate(30px, -50px) scale(1.1);
          }
          66% {
            transform: translate(-20px, 20px) scale(0.9);
          }
          100% {
            transform: translate(0px, 0px) scale(1);
          }
        }
        .animate-blob {
          animation: blob 7s infinite;
        }
        .animation-delay-2000 {
          animation-delay: 2s;
        }
        .animation-delay-4000 {
          animation-delay: 4s;
        }
      `}</style>
    </div>
  );
}

export default App;