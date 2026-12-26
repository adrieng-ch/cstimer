export default {
    // The page puts clicks on spans, and the space bar has to stay with the timer, so these
    // cannot become buttons one by one
    compilerOptions: { warningFilter: (warning) => !warning.code.startsWith("a11y_") },
};
